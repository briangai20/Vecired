-- Ubicación de cada producto y conteo de stock (2026-12-16).
--
-- 1. productos.ubicacion: dónde está en el local ("Estante 3", "Depósito",
--    "Vidriera"). Se ve en el mostrador, en las reservas y en el conteo.
-- 2. Conteo: se pasan los códigos con la cámara o el lector y se aplican las
--    diferencias de una vez. Queda en el historial con el motivo "conteo" y,
--    si el dueño protegió los cambios de stock, pide el código una sola vez.

-- ---------------------------------------------------------------------
-- 1. Ubicación
-- ---------------------------------------------------------------------
alter table public.productos add column ubicacion text check (length(ubicacion) <= 60);

-- ---------------------------------------------------------------------
-- 2. Conteo
-- ---------------------------------------------------------------------
alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra', 'vencido', 'conteo'));

-- p_items: [{ "producto": 12, "cantidad": 7 }, …] con lo contado de cada uno.
-- Los que no estaban "exacto" pasan a stock exacto con lo contado.
create function public.aplicar_conteo(p_comercio bigint, p_items jsonb)
returns table (cambiados integer, iguales integer)
language plpgsql security definer set search_path = ''
as $$
declare
  it jsonb;
  p public.productos;
  v_cant integer;
  v_cambios text[] := '{}';
  v_cambiados integer := 0;
  v_iguales integer := 0;
begin
  if not public.puede_en(p_comercio, 'productos') then
    raise exception 'No tenés permiso para cambiar el stock de este comercio';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El conteo está vacío';
  end if;
  if jsonb_array_length(p_items) > 5000 then
    raise exception 'Demasiados productos en un conteo';
  end if;

  -- Primero se revisa todo (y se arma el detalle de lo que cambia).
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    if v_cant is null or v_cant < 0 or v_cant > 999999 then
      raise exception 'Cantidad contada no válida';
    end if;
    select * into p from public.productos where id = (it ->> 'producto')::bigint and comercio_id = p_comercio for update;
    if not found then
      raise exception 'Un producto del conteo no es de este comercio';
    end if;
    if p.modo is distinct from 'exacto' or coalesce(p.stock, 0) <> v_cant then
      v_cambios := v_cambios || format('%s: %s → %s', p.nombre, case when p.modo = 'exacto' then coalesce(p.stock, 0)::text else 'sin contar' end, v_cant);
    end if;
  end loop;

  -- Si el dueño protegió los cambios de stock, el código se pide una vez por todo el conteo.
  if cardinality(v_cambios) > 0 then
    perform public.exigir_codigo(p_comercio, 'stock',
      format('Conteo de stock: %s %s', cardinality(v_cambios), case when cardinality(v_cambios) = 1 then 'cambio' else 'cambios' end)
        || ' (' || array_to_string(v_cambios[1:15], '; ') || case when cardinality(v_cambios) > 15 then '; …' else '' end || ')');
  end if;

  perform set_config('vecired.motivo', 'conteo', true);
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    select * into p from public.productos where id = (it ->> 'producto')::bigint and comercio_id = p_comercio;
    if p.modo is distinct from 'exacto' or coalesce(p.stock, 0) <> v_cant then
      update public.productos set modo = 'exacto', stock = v_cant, semaforo = null, actualizado_en = now() where id = p.id;
      v_cambiados := v_cambiados + 1;
    else
      -- Contado y da igual: queda confirmado.
      update public.productos set actualizado_en = now() where id = p.id;
      v_iguales := v_iguales + 1;
    end if;
  end loop;
  perform set_config('vecired.motivo', '', true);
  return query select v_cambiados, v_iguales;
end;
$$;
revoke execute on function public.aplicar_conteo(bigint, jsonb) from public, anon;
grant execute on function public.aplicar_conteo(bigint, jsonb) to authenticated;
