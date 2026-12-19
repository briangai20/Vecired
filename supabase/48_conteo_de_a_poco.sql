-- Conteo de a poco (2026-12-19): cada día VeciRed propone unos pocos
-- productos para contar, primero los que nunca se contaron o hace más que no,
-- los que más se venden y los que tuvieron diferencias. Para eso se guarda
-- cuándo se contó cada producto (aunque haya dado igual) y cuántas veces un
-- conteo encontró diferencias.
--
-- Es una tabla aparte (no columnas de productos) porque los productos los ve
-- cualquiera desde la web y esto es solo del comercio. La escribe solo
-- aplicar_conteo; el panel la lee.

create table public.conteos_producto (
  producto_id bigint primary key references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  contado_en timestamptz not null,
  diferencias integer not null default 0, -- veces que un conteo encontró diferencia
  ultima_diferencia integer -- contado menos sistema, la última vez
);
create index on public.conteos_producto (comercio_id);
alter table public.conteos_producto enable row level security;
create policy "conteos: ver" on public.conteos_producto for select to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.conteos_producto from anon, authenticated;
grant select on public.conteos_producto to authenticated;

-- aplicar_conteo, igual que antes, pero anota cada producto contado.
create or replace function public.aplicar_conteo(p_comercio bigint, p_items jsonb)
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
      -- Diferencia de verdad solo si ya tenía cantidad exacta.
      insert into public.conteos_producto as c (producto_id, comercio_id, contado_en, diferencias, ultima_diferencia)
      values (p.id, p_comercio, now(), case when p.modo = 'exacto' then 1 else 0 end, case when p.modo = 'exacto' then v_cant - coalesce(p.stock, 0) end)
      on conflict (producto_id) do update set contado_en = now(),
        diferencias = c.diferencias + case when p.modo = 'exacto' then 1 else 0 end,
        ultima_diferencia = case when p.modo = 'exacto' then v_cant - coalesce(p.stock, 0) else c.ultima_diferencia end;
    else
      -- Contado y da igual: queda confirmado.
      update public.productos set actualizado_en = now() where id = p.id;
      v_iguales := v_iguales + 1;
      insert into public.conteos_producto as c (producto_id, comercio_id, contado_en, ultima_diferencia)
      values (p.id, p_comercio, now(), 0)
      on conflict (producto_id) do update set contado_en = now(), ultima_diferencia = 0;
    end if;
  end loop;
  perform set_config('vecired.motivo', '', true);
  return query select v_cambiados, v_iguales;
end;
$$;
