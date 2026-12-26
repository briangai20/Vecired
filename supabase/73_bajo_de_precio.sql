-- VeciRed · "Bajó de precio" (2026-12-26)
-- 1) Cada producto guardado con el corazón recuerda el precio que tenía
--    (favoritos.precio_ref). El cliente no puede cambiarlo.
-- 2) Una vez por día (10:00) se compara con el precio de ese momento: si bajó
--    un 5% o más, avisa. Se mira una vez por día para que un precio mal escrito
--    y corregido enseguida no mande avisos, y va un solo aviso por persona aunque
--    hayan bajado muchos productos. Como mucho uno por producto por semana.
-- 3) No avisa lo agotado ni lo que está en oferta (eso ya tiene su aviso), ni a
--    quien trabaja en el comercio.
-- 4) La función "baja_precio" de Mi gestión arranca prendida para todos.

alter table public.favoritos add column precio_ref numeric, add column precio_avisado_en timestamptz;

update public.favoritos f set precio_ref = p.precio from public.productos p where p.id = f.producto_id;

create function public.anotar_precio_favorito()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  new.precio_ref := (select precio from public.productos where id = new.producto_id);
  new.precio_avisado_en := null;
  return new;
end;
$$;
revoke all on function public.anotar_precio_favorito() from public, anon, authenticated;

create trigger anotar_precio_favorito
before insert on public.favoritos
for each row execute function public.anotar_precio_favorito();

create function public.avisar_bajas_de_precio()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_avisos integer;
begin
  -- Lo que subió, o el comercio que tiene la función apagada: se anota el precio
  -- de hoy y no se avisa.
  update public.favoritos f set precio_ref = p.precio
  from public.productos p
  where p.id = f.producto_id and p.precio is distinct from f.precio_ref
    and (f.precio_ref is null or p.precio is null or p.precio > f.precio_ref or not public.usa_funcion(p.comercio_id, 'baja_precio'));

  with bajaron as (
    select f.id, f.usuario_id, f.precio_ref as antes, p.precio as ahora, p.id as producto_id, p.nombre, c.nombre as comercio
    from public.favoritos f
    join public.productos p on p.id = f.producto_id
    join public.comercios c on c.id = p.comercio_id
    where p.activo and p.precio > 0 and p.precio <= f.precio_ref * 0.95
      and c.aprobado and c.dado_de_baja_en is null
      and (p.modo in ('consultar', 'pedido') or public.hay_stock(p))
      and (f.precio_avisado_en is null or f.precio_avisado_en < now() - interval '7 days')
      and not exists (
        select 1 from public.ofertas o
        where o.producto_id = p.id and o.precio_oferta is not null and o.hasta >= (now() at time zone 'America/Argentina/Buenos_Aires')::date
      )
      and c.dueno_id <> f.usuario_id
      and not exists (select 1 from public.comercio_miembros m where m.comercio_id = c.id and m.usuario_id = f.usuario_id)
  ), anotados as (
    update public.favoritos f set precio_ref = b.ahora, precio_avisado_en = now() from bajaron b where b.id = f.id
  ), por_persona as (
    select usuario_id, count(*) as cuantos, min(producto_id) as producto_id, min(nombre) as nombre, min(comercio) as comercio, min(antes) as antes, min(ahora) as ahora,
      string_agg(nombre, ', ' order by ahora / antes, nombre) as nombres
    from bajaron
    group by usuario_id
  )
  insert into public.notificaciones (usuario_id, titulo, cuerpo, enlace, tono, categoria)
  select usuario_id,
    left(case when cuantos = 1 then 'Bajó de precio: ' || nombre else 'Bajaron de precio ' || cuantos || ' de tus favoritos' end, 140),
    left(case when cuantos = 1
      then 'En ' || comercio || ' pasó de $ ' || replace(to_char(round(antes), 'FM999,999,999,990'), ',', '.') || ' a $ ' || replace(to_char(round(ahora), 'FM999,999,999,990'), ',', '.') || '.'
      else nombres || '.' end, 280),
    case when cuantos = 1 then '/producto/' || producto_id else '/favoritos' end,
    'bien', 'ofertas'
  from por_persona;
  get diagnostics v_avisos = row_count;
  return v_avisos;
end;
$$;
revoke all on function public.avisar_bajas_de_precio() from public, anon, authenticated;

select cron.schedule('avisar-bajas-de-precio', '0 13 * * *', 'select public.avisar_bajas_de_precio()');

update public.gestion_comercio set funciones = funciones || 'baja_precio'::text where not ('baja_precio' = any (funciones));
