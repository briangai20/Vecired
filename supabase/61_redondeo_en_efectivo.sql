-- Redondeo en efectivo (2026-12-23): si pagan en efectivo, el total baja al
-- múltiplo de $10, $50 o $100 que eligió el comercio. Siempre a favor del
-- cliente. Es una función opcional ("redondeo" en Mi gestión).
--
-- Lo que no se cobra va en ventas.absorbido, como lo que se perdona por falta
-- de cambio: la caja, los turnos y los cierres ya lo descuentan. La diferencia:
-- hasta el redondeo del comercio no pide código ni queda en el registro.

alter table public.gestion_comercio
  add column redondeo integer not null default 10 check (redondeo in (10, 50, 100));

-- Cuánto se puede redondear en una venta sin código. Una venta más chica que
-- el paso no se redondea (quedaría gratis).
create function public.redondeo_de(p_comercio bigint, p_medio text, p_total numeric)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select mod(round(p_total, 2), g.redondeo)
    from public.gestion_comercio g
    where g.comercio_id = p_comercio and 'redondeo' = any (g.funciones) and p_medio = 'efectivo' and p_total >= g.redondeo
  ), 0);
$$;
revoke execute on function public.redondeo_de(bigint, text, numeric) from public, anon, authenticated;

-- Cambios puntuales a funciones que ya están; si alguno no se encuentra, la
-- migración se corta (igual que en supabase/60_venta_por_peso.sql).
create function pg_temp.cambiar(p_firma text, p_antes text, p_despues text)
returns void
language plpgsql
as $$
declare
  d text := pg_get_functiondef(p_firma::regprocedure);
begin
  if (length(d) - length(replace(d, p_antes, ''))) <> length(p_antes) then
    raise exception 'En % tiene que estar una sola vez: %', p_firma, p_antes;
  end if;
  execute replace(d, p_antes, p_despues);
end;
$$;

select pg_temp.cambiar('public.registrar_venta(bigint,jsonb,text,bigint,numeric,bigint)',
  'if v_absorbido > 0 then',
  'if v_absorbido > public.redondeo_de(p_comercio, p_medio, v_total) then');

-- Nunca se devuelve más plata de la que se cobró (lo absorbido no se cobró).
select pg_temp.cambiar('public.devolver_venta(bigint,jsonb,text,text)',
  'v_total := round(v_total, 2);',
  'v_total := greatest(0, least(round(v_total, 2), v.total - v.absorbido - coalesce((select sum(d.total) from public.devoluciones d where d.venta_id = v.id and d.id <> v_dev), 0)));');

-- Una sucursal nueva también copia de a cuánto redondea.
select pg_temp.cambiar('public.copiar_estructura(bigint,bigint)',
  'insert into public.gestion_comercio (comercio_id, funciones)',
  'insert into public.gestion_comercio (comercio_id, redondeo, funciones)');
select pg_temp.cambiar('public.copiar_estructura(bigint,bigint)',
  'select p_destino, array_remove(g.funciones, ''pases'')',
  'select p_destino, g.redondeo, array_remove(g.funciones, ''pases'')');
