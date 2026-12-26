-- "Suele responder en 10 minutos": cuánto tarda el comercio en responder una
-- reserva, para mostrarlo en su página.

-- Cuándo respondió (aceptó, rechazó u ofreció otra cosa). actualizada_en no
-- sirve: cambia de nuevo cuando el cliente retira o cancela.
alter table public.reservas add column respondida_en timestamptz;

create function public.anotar_respuesta()
returns trigger
language plpgsql
set search_path to ''
as $$
begin
  new.respondida_en := now();
  return new;
end;
$$;
revoke all on function public.anotar_respuesta() from public, anon, authenticated;
create trigger anotar_respuesta before update of estado on public.reservas
  for each row when (old.estado = 'pendiente' and new.estado in ('aceptada', 'rechazada', 'alternativa'))
  execute function public.anotar_respuesta();

-- Los minutos que suele tardar (la mitad de las veces o más), con el local
-- abierto y redondeados para arriba. Las que dejó vencer cuentan como 2 horas.
-- Null si hay pocas (menos de 5 respondidas o de 3 clientes), si tarda más de
-- una hora o si el comercio lo apagó en Mi gestión.
create function public.tiempo_de_respuesta(p_comercio bigint)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  with pedidos as (
    -- Un pedido de varios productos es una sola respuesta.
    select distinct on (coalesce(r.pedido, -r.id)) r.comprador_id, r.creada_en, r.respondida_en
    from public.reservas r join public.comercios c on c.id = r.comercio_id
    where r.comercio_id = p_comercio and r.comprador_id <> c.dueno_id
      and public.usa_funcion(p_comercio, 'responde')
      and r.creada_en > now() - interval '90 days'
      -- Las vencidas de antes de anotar las respuestas no se pueden comparar con nada.
      and (r.respondida_en is not null or (r.estado = 'vencida' and r.creada_en >= '2026-12-27 00:00-03'))
    order by coalesce(r.pedido, -r.id), r.respondida_en nulls last
  ),
  ultimos as (select * from pedidos order by creada_en desc limit 50),
  cuenta as (
    select percentile_cont(0.5) within group (order by case when respondida_en is null then 120 else public.minutos_abierto(p_comercio, creada_en, respondida_en) end) suele,
      count(respondida_en) respondidas, count(distinct comprador_id) clientes
    from ultimos
  )
  select (select min(b) from unnest(array[5, 10, 15, 20, 30, 45, 60]) b where b >= suele)
  from cuenta where respondidas >= 5 and clientes >= 3;
$$;
revoke all on function public.tiempo_de_respuesta(bigint) from public;
grant execute on function public.tiempo_de_respuesta(bigint) to anon, authenticated, service_role;

update public.gestion_comercio set funciones = funciones || 'responde'::text where not ('responde' = any (funciones));
