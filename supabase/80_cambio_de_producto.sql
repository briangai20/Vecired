-- Cambiar un producto por otro en un solo paso: lo que trae el cliente se
-- devuelve y lo que se lleva sale como una venta nueva, las dos cosas juntas o
-- ninguna. Las dos van por el mismo medio de pago, así en la caja queda solo
-- la diferencia.

-- La venta con lo que se llevó. Sin clave foránea a propósito: con dos
-- relaciones entre devoluciones y ventas, la API no sabe cuál usar y fallan las
-- consultas que piden las devoluciones de una venta.
alter table public.devoluciones add column venta_cambio bigint;
create unique index devoluciones_venta_cambio on public.devoluciones (venta_cambio) where venta_cambio is not null;

create function public.cambiar_productos(p_venta bigint, p_items jsonb, p_nuevos jsonb, p_medio text, p_motivo text default null)
returns table (numero integer, devuelto numeric, total numeric, absorbido numeric, faltantes numeric)
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.ventas;
  d record;
  n record;
  v_medio text := p_medio;
  v_abs numeric := 0;
  v_mp text;
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or not public.puede_en(v.comercio_id, 'vender') then
    raise exception 'Venta no encontrada';
  end if;
  if v.medio_pago = 'fiado' then
    v_medio := 'cuenta';
  end if;
  if jsonb_typeof(p_nuevos) is distinct from 'array' or jsonb_array_length(p_nuevos) = 0 then
    raise exception 'Elegí qué se lleva';
  end if;

  select * into d from public.devolver_venta(p_venta, p_items, v_medio, p_motivo);

  -- Un cambio no es una compra: las promos no se aplican.
  perform set_config('vecired.cambio', '1', true);
  select * into n from public.registrar_venta(v.comercio_id, p_nuevos, case when v_medio = 'cuenta' then 'fiado' else v_medio end, v.cliente_id);
  perform set_config('vecired.cambio', '', true);

  -- Si paga una diferencia en efectivo, se redondea como cualquier cobro.
  if n.total > d.total then
    v_abs := public.redondeo_de(v.comercio_id, v_medio, n.total - d.total);
    if v_abs > 0 then
      update public.ventas x set absorbido = v_abs where x.id = n.venta_id;
    end if;
  end if;

  -- Mercado Pago solo devolvería el total de lo que trajo, no la diferencia.
  select x.mp_estado into v_mp from public.devoluciones x where x.id = d.devolucion_id;
  if v_mp is not null and n.total < d.total then
    raise exception 'La diferencia no se puede devolver por Mercado Pago: elegí otro medio';
  end if;

  update public.devoluciones x
  set venta_cambio = n.venta_id, mp_estado = null, mp_monto = null,
      motivo = left('Cambio por la venta N.º ' || lpad(n.numero::text, 5, '0') || coalesce(': ' || x.motivo, ''), 200)
  where x.id = d.devolucion_id;
  return query select n.numero, d.total, n.total, v_abs, n.faltantes;
end;
$$;
revoke all on function public.cambiar_productos(bigint, jsonb, jsonb, text, text) from public, anon;
grant execute on function public.cambiar_productos(bigint, jsonb, jsonb, text, text) to authenticated, service_role;

create function pg_temp.cambiar(v text, a text, b text) returns text language plpgsql as $$
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then
    raise exception 'No está una sola vez: %', a;
  end if;
  return replace(v, a, b);
end $$;

do $$
declare
  v text;
begin
  v := pg_get_functiondef('public.aplicar_promos(bigint,bigint,text)'::regprocedure);
  execute pg_temp.cambiar(v, 'if n = 0 or', 'if n = 0 or coalesce(current_setting(''vecired.cambio'', true), '''') = ''1'' or');

  -- Anular solo lo que se llevó dejaría devuelta la otra parte.
  v := pg_get_functiondef('public.anular_venta(bigint)'::regprocedure);
  execute pg_temp.cambiar(v, 'perform set_config(''vecired.motivo'', ''venta_anulada'', true);', $t$if exists (select 1 from public.devoluciones d where d.venta_cambio = v.id) then
    raise exception 'Esta venta es el cambio de otra y no se puede anular: si trae el producto de vuelta, usá Devolver';
  end if;
  perform set_config('vecired.motivo', 'venta_anulada', true);$t$);

  -- En un cambio, lo devuelto resta del medio de la diferencia, donde se sumó lo nuevo.
  v := pg_get_functiondef('public.resumen_ventas(bigint,timestamptz,timestamptz)'::regprocedure);
  execute pg_temp.cambiar(v, 've.medio_pago, ve.medio2, case when ve.medio2 is null then 0 else', 'case when d.venta_cambio is null then ve.medio_pago when d.medio_pago = ''cuenta'' then ''fiado'' else d.medio_pago end medio_pago, case when d.venta_cambio is null then ve.medio2 end medio2, case when ve.medio2 is null or d.venta_cambio is not null then 0 else');
end $$;

update public.gestion_comercio set funciones = funciones || 'cambios'::text where not ('cambios' = any (funciones));
