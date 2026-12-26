-- VeciRed · "Avisame cuando haya" (2026-12-26)
-- 1) Quién espera un producto agotado. Se guarda solo la cuenta y el producto, y
--    se borra al avisar, si la persona lo cancela o si se borra la cuenta o el producto.
-- 2) Cuando el producto vuelve a tener stock (por lo que sea: se carga, llega una
--    compra, se anula una venta), le llega un aviso a cada uno, una sola vez.
-- 3) El comercio ve cuántos esperan cada producto, nunca quiénes son.
-- 4) La función "espera" de Mi gestión arranca prendida para todos. Si se apaga,
--    no se anota nadie más, pero a los que ya esperaban se les avisa igual.

create table public.esperas_stock (
  usuario_id uuid not null references public.perfiles (id) on delete cascade,
  producto_id bigint not null references public.productos (id) on delete cascade,
  creada_en timestamptz not null default now(),
  primary key (usuario_id, producto_id)
);
create index esperas_stock_producto_idx on public.esperas_stock (producto_id);

-- Nadie la toca directo: solo con las funciones de abajo.
alter table public.esperas_stock enable row level security;
revoke all on public.esperas_stock from public, anon, authenticated;

create function public.hay_stock(p public.productos)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select case p.modo when 'exacto' then coalesce(p.stock, 0) > 0 when 'semaforo' then p.semaforo is not null and p.semaforo <> 'no' else false end;
$$;
revoke all on function public.hay_stock(public.productos) from public, anon, authenticated;

-- ¿Se ofrece el botón en este producto, y ya me anoté? (también sin sesión)
create function public.espera_de(p_producto bigint)
returns table (se_ofrece boolean, anotado boolean)
language sql
stable
security definer
set search_path to ''
as $$
  select public.usa_funcion(p.comercio_id, 'espera') and not public.puede_en(p.comercio_id, 'vender'),
    exists (select 1 from public.esperas_stock e where e.producto_id = p.id and e.usuario_id = (select auth.uid()))
  from public.productos p
  join public.comercios c on c.id = p.comercio_id
  where p.id = p_producto and p.activo and c.aprobado and c.dado_de_baja_en is null;
$$;
revoke all on function public.espera_de(bigint) from public;
grant execute on function public.espera_de(bigint) to anon, authenticated;

-- Anotarse o dejar de esperar. Devuelve si quedó anotado.
create function public.esperar_stock(p_producto bigint, p_quiero boolean)
returns boolean
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_yo uuid := auth.uid();
  p public.productos;
begin
  if v_yo is null then
    raise exception 'Ingresá a tu cuenta para que te avisemos.' using errcode = 'P0001';
  end if;
  if not coalesce(p_quiero, false) then
    delete from public.esperas_stock where usuario_id = v_yo and producto_id = p_producto;
    return false;
  end if;
  -- Se traba el producto: si justo lo reponen, o se anota antes y le avisa, o ya ve que hay.
  select pr.* into p
  from public.productos pr
  join public.comercios c on c.id = pr.comercio_id
  where pr.id = p_producto and pr.activo and c.aprobado and c.dado_de_baja_en is null
  for share of pr;
  if not found or not public.usa_funcion(p.comercio_id, 'espera') then
    raise exception 'Este producto no tiene avisos.' using errcode = 'P0001';
  end if;
  if public.puede_en(p.comercio_id, 'vender') then
    raise exception 'Es un producto de tu comercio.' using errcode = 'P0001';
  end if;
  if public.hay_stock(p) then
    raise exception 'Ya hay stock: actualizá la página.' using errcode = 'P0001';
  end if;
  if p.modo not in ('exacto', 'semaforo') then
    raise exception 'Este producto no tiene avisos.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.esperas_stock where usuario_id = v_yo) >= 50 then
    raise exception 'Ya estás esperando 50 productos. Cancelá alguno para sumar otro.' using errcode = 'P0001';
  end if;
  insert into public.esperas_stock (usuario_id, producto_id) values (v_yo, p_producto) on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.esperar_stock(bigint, boolean) from public, anon;
grant execute on function public.esperar_stock(bigint, boolean) to authenticated;

-- Para el panel: cuántos esperan cada producto del comercio.
create function public.esperas_del_comercio(p_comercio bigint)
returns table (producto_id bigint, cuantos integer)
language sql
stable
security definer
set search_path to ''
as $$
  select e.producto_id, count(*)::integer
  from public.esperas_stock e
  join public.productos p on p.id = e.producto_id
  where p.comercio_id = p_comercio and public.puede_en(p_comercio, 'vender')
  group by e.producto_id;
$$;
revoke all on function public.esperas_del_comercio(bigint) from public, anon;
grant execute on function public.esperas_del_comercio(bigint) to authenticated;

create function public.avisar_volvio()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_comercio text;
begin
  if not new.activo or not public.hay_stock(new) or not exists (select 1 from public.esperas_stock where producto_id = new.id) then
    return null;
  end if;
  select nombre into v_comercio from public.comercios where id = new.comercio_id and aprobado and dado_de_baja_en is null;
  if v_comercio is null then
    return null;
  end if;
  with avisados as (
    delete from public.esperas_stock where producto_id = new.id returning usuario_id
  )
  insert into public.notificaciones (usuario_id, titulo, cuerpo, enlace, tono, categoria)
  select usuario_id, left('Ya hay ' || new.nombre, 140), left('Volvió a ' || v_comercio || '. Miralo antes de que se termine.', 280), '/producto/' || new.id, 'bien', 'favoritos'
  from avisados;
  return null;
end;
$$;
revoke all on function public.avisar_volvio() from public, anon, authenticated;

create trigger avisar_volvio
after update of stock, semaforo, modo, activo on public.productos
for each row execute function public.avisar_volvio();

update public.gestion_comercio set funciones = funciones || 'espera'::text where not ('espera' = any (funciones));
