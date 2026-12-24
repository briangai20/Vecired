-- VeciRed · Revisar el stock antes de que figure "sin confirmar" (2026-12-24)
-- 1) El stock con cantidad exacta se da por bueno 15 días (antes 7). Los de
--    "hay / poco / no hay" siguen en 3. Igual que DIAS_STOCK en web/src/lib/formato.ts.
-- 2) Un aviso por día (9:00) a la campanita con cuántos productos están por
--    quedar sin confirmar: a los 2 días de vencer (1 los de "hay / poco").
--    Le llega al dueño y a quien maneja los productos de ese local.
-- 3) La función "revision" de Mi gestión arranca prendida para todos.

do $$
declare
  v text := pg_get_functiondef('public.preparar_retiro_ya()'::regprocedure);
begin
  if position('interval ''7 days''' in v) = 0 then
    raise exception 'preparar_retiro_ya cambió: revisar a mano';
  end if;
  execute replace(v, 'interval ''7 days''', 'interval ''15 days''');
end $$;

create or replace function public.avisar_stock_por_vencer()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  c record;
  v_enlace constant text := '/panel/productos/revisar';
  v_avisos integer := 0;
begin
  -- Se elige acá a quién del equipo le llega (solo el de ese local), así que no se copia solo.
  perform set_config('vecired.copiando_aviso', 'si', true);
  for c in
    select co.id, co.nombre, co.dueno_id, count(*) as cuantos
    from public.comercios co
    join public.productos p on p.comercio_id = co.id and p.activo
    where co.aprobado and co.dado_de_baja_en is null
      and public.usa_funcion(co.id, 'revision')
      and ((p.modo = 'exacto' and p.actualizado_en between now() - interval '15 days' and now() - interval '13 days')
        or (p.modo = 'semaforo' and p.actualizado_en between now() - interval '3 days' and now() - interval '2 days'))
    group by co.id, co.nombre, co.dueno_id
  loop
    insert into public.notificaciones (usuario_id, titulo, cuerpo, enlace, tono, categoria)
    select x.usuario_id,
      case when c.cuantos = 1 then 'Revisá el stock de 1 producto' else 'Revisá el stock de ' || c.cuantos || ' productos' end,
      left('En ' || c.nombre || case when c.cuantos = 1 then ' está' else ' están' end || ' por figurar como "Stock sin confirmar". Decí si sigue igual o cuánto queda.', 280),
      v_enlace, 'accion', 'cuenta'
    from (
      select c.dueno_id as usuario_id
      union
      select m.usuario_id from public.comercio_miembros m
      where m.comercio_id = c.id and (m.rol = 'encargado' or 'productos' = any (m.permisos))
    ) x
    -- Si corre dos veces el mismo día, no se repite.
    where not exists (
      select 1 from public.notificaciones n
      where n.usuario_id = x.usuario_id and n.enlace = v_enlace and n.creada_en > now() - interval '20 hours'
        and starts_with(n.cuerpo, 'En ' || c.nombre || ' est')
    );
    v_avisos := v_avisos + 1;
  end loop;
  perform set_config('vecired.copiando_aviso', '', true);
  return v_avisos;
end;
$$;
revoke all on function public.avisar_stock_por_vencer() from public, anon, authenticated;

select cron.schedule('avisar-stock-por-vencer', '0 12 * * *', 'select public.avisar_stock_por_vencer()');

update public.gestion_comercio set funciones = funciones || 'revision'::text where not ('revision' = any (funciones));
