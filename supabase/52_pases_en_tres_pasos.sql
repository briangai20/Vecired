-- Pases en tres pasos (2026-12-21): cada sucursal toca solo su stock.
--
-- Antes, un pase bajaba el stock de un local y subía el del otro de una vez.
-- Ahora:
--   1. La sucursal que necesita mercadería la pide (estado "pedido"), o la
--      que tiene de más la envía por su cuenta (directo a "enviado").
--   2. La que la tiene acepta el pedido y la envía: baja SU stock ("enviado").
--      También puede rechazarlo.
--   3. Cuando llega, la otra marca "recibido": sube SU stock (si no tenía el
--      producto, se crea con el mismo precio y costo).
-- Cada paso lo hace alguien que trabaja en ESA sucursal (vendedores incluidos), desde
-- su propio panel (p_local es el local del panel; la base controla que sea
-- de ese lado del pase).

alter table public.pases
  add column estado text not null default 'recibido' check (estado in ('pedido', 'enviado', 'recibido', 'rechazado', 'cancelado')),
  add column pedido_en timestamptz,
  add column enviado_en timestamptz,
  add column enviado_por uuid references auth.users (id) on delete set null,
  add column recibido_en timestamptz,
  add column recibido_por uuid references auth.users (id) on delete set null,
  add column respuesta text check (length(respuesta) <= 200);
-- Los pases de antes ya se hicieron de una vez.
update public.pases set enviado_en = creado_en, recibido_en = creado_en where estado = 'recibido';
create index on public.pases (enviado_por);
create index on public.pases (recibido_por);
create index on public.pases (origen_id, estado);
create index on public.pases (destino_id, estado);
-- Los ven todos los que trabajan en cualquiera de las dos sucursales.
drop policy "pases: ver" on public.pases;
create policy "pases: ver" on public.pases for select to authenticated
  using (public.puede_en(origen_id, 'vender') or public.puede_en(destino_id, 'vender'));

drop function public.pasar_mercaderia(bigint, bigint, jsonb, text);

-- Sube o baja el stock de un producto de un local, anotado como pase.
create function public.mover_por_pase(p_producto bigint, p_delta integer, p_nota text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('vecired.motivo', 'pase', true);
  perform set_config('vecired.nota', p_nota, true);
  update public.productos set stock = coalesce(stock, 0) + p_delta, actualizado_en = now() where id = p_producto and modo = 'exacto';
  perform set_config('vecired.motivo', '', true);
  perform set_config('vecired.nota', '', true);
end;
$$;
revoke execute on function public.mover_por_pase(bigint, integer, text) from public, anon, authenticated;

-- Limpia la lista de un pase: productos del local que envía, cantidades válidas,
-- repetidos sumados. Devuelve [{producto, nombre, cantidad}].
create function public.items_de_pase(p_origen bigint, p_items jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_lista jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'Elegí qué mercadería pasar';
  end if;
  if exists (select 1 from jsonb_array_elements(p_items) i
             where (i ->> 'cantidad') is null or (i ->> 'cantidad')::numeric not between 1 and 99999) then
    raise exception 'Revisá las cantidades';
  end if;
  select jsonb_agg(jsonb_build_object('producto', p.id, 'nombre', concat_ws(' · ', p.nombre, p.medida, p.color), 'cantidad', x.cantidad) order by p.nombre)
  into v_lista
  from (select (i ->> 'producto')::bigint producto, sum((i ->> 'cantidad')::integer) cantidad from jsonb_array_elements(p_items) i group by 1) x
  join public.productos p on p.id = x.producto and p.comercio_id = p_origen;
  if v_lista is null or jsonb_array_length(v_lista) <> (select count(distinct i ->> 'producto') from jsonb_array_elements(p_items) i) then
    raise exception 'Algún producto no es de la sucursal que lo manda';
  end if;
  return v_lista;
end;
$$;
revoke execute on function public.items_de_pase(bigint, jsonb) from public, anon, authenticated;

-- Baja el stock del que envía (si alcanza) y devuelve cuántas unidades salieron.
create function public.despachar_items(p_pase public.pases, p_items jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  i jsonb;
  p public.productos;
  v_destino text := (select nombre from public.comercios where id = p_pase.destino_id);
  v_total integer := 0;
begin
  perform public.exigir_codigo(p_pase.origen_id, 'stock', format('Envío a %s', v_destino));
  for i in select * from jsonb_array_elements(p_items) loop
    select * into p from public.productos where id = (i ->> 'producto')::bigint and comercio_id = p_pase.origen_id for update;
    if p.modo = 'exacto' and coalesce(p.stock, 0) < (i ->> 'cantidad')::integer then
      raise exception 'No hay tanto de %: quedan %', p.nombre, coalesce(p.stock, 0);
    end if;
    perform public.mover_por_pase(p.id, -(i ->> 'cantidad')::integer, 'Enviado a ' || v_destino);
    v_total := v_total + (i ->> 'cantidad')::integer;
  end loop;
  return v_total;
end;
$$;
revoke execute on function public.despachar_items(public.pases, jsonb) from public, anon, authenticated;

-- ¿Puede esta persona hacer este paso desde este local?
create function public.controlar_lado(p_local bigint, p_lado bigint)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_local is distinct from p_lado or not public.puede_en(p_local, 'vender') then
    raise exception 'Esto lo hace la otra sucursal desde su panel';
  end if;
end;
$$;
revoke execute on function public.controlar_lado(bigint, bigint) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Las otras sucursales y lo que tienen (solo para ver y pedir)
-- ---------------------------------------------------------------------
create function public.otras_sucursales(p_local bigint)
returns table (id bigint, nombre text, direccion text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.id, o.nombre, o.direccion
  from public.comercios c join public.comercios o on o.dueno_id = c.dueno_id and o.id <> c.id and o.dado_de_baja_en is null
  where c.id = p_local and c.dado_de_baja_en is null and public.puede_en(p_local, 'vender')
  order by o.id;
$$;
revoke execute on function public.otras_sucursales(bigint) from public, anon;
grant execute on function public.otras_sucursales(bigint) to authenticated;

create function public.mercaderia_de(p_local bigint, p_otra bigint)
returns table (id bigint, nombre text, marca text, medida text, color text, codigo text, stock integer, exacto boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.nombre, p.marca, p.medida, p.color, p.codigo, case when p.modo = 'exacto' then greatest(0, coalesce(p.stock, 0)) end, p.modo = 'exacto'
  from public.productos p
  where p.comercio_id = p_otra and p.activo
    and public.puede_en(p_local, 'vender') and public.mismo_dueno(p_local, p_otra)
  order by p.nombre
  limit 5000;
$$;
revoke execute on function public.mercaderia_de(bigint, bigint) from public, anon;
grant execute on function public.mercaderia_de(bigint, bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Los pasos
-- ---------------------------------------------------------------------

-- 1a. Pedir mercadería a otra sucursal (no toca ningún stock).
create function public.pedir_mercaderia(p_local bigint, p_a bigint, p_items jsonb, p_nota text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lista jsonb;
  v_id bigint;
begin
  perform public.controlar_lado(p_local, p_local);
  if not public.mismo_dueno(p_local, p_a) then
    raise exception 'Elegí otra sucursal';
  end if;
  v_lista := public.items_de_pase(p_a, p_items);
  insert into public.pases (origen_id, destino_id, items, unidades, nota, autor_id, estado, pedido_en)
  values (p_a, p_local, v_lista, (select sum((i ->> 'cantidad')::integer) from jsonb_array_elements(v_lista) i),
    nullif(left(trim(coalesce(p_nota, '')), 200), ''), (select auth.uid()), 'pedido', now())
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.pedir_mercaderia(bigint, bigint, jsonb, text) from public, anon;
grant execute on function public.pedir_mercaderia(bigint, bigint, jsonb, text) to authenticated;

-- 1b. Enviar mercadería sin que la pidan: baja el stock propio.
create function public.enviar_mercaderia(p_local bigint, p_a bigint, p_items jsonb, p_nota text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lista jsonb;
  nuevo public.pases;
begin
  perform public.controlar_lado(p_local, p_local);
  if not public.mismo_dueno(p_local, p_a) then
    raise exception 'Elegí otra sucursal';
  end if;
  v_lista := public.items_de_pase(p_local, p_items);
  insert into public.pases (origen_id, destino_id, items, unidades, nota, autor_id, estado, enviado_en, enviado_por)
  values (p_local, p_a, v_lista, (select sum((i ->> 'cantidad')::integer) from jsonb_array_elements(v_lista) i),
    nullif(left(trim(coalesce(p_nota, '')), 200), ''), (select auth.uid()), 'enviado', now(), (select auth.uid()))
  returning * into nuevo;
  perform public.despachar_items(nuevo, v_lista);
  return nuevo.id;
end;
$$;
revoke execute on function public.enviar_mercaderia(bigint, bigint, jsonb, text) from public, anon;
grant execute on function public.enviar_mercaderia(bigint, bigint, jsonb, text) to authenticated;

-- 2a. La sucursal a la que le pidieron envía (lo que pidieron o menos): baja su stock.
create function public.despachar_pedido(p_local bigint, p_pase bigint, p_items jsonb, p_respuesta text default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.pases;
  v_lista jsonb;
begin
  select * into v from public.pases where id = p_pase for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  perform public.controlar_lado(p_local, v.origen_id);
  if v.estado <> 'pedido' then
    raise exception 'Este pedido ya se respondió';
  end if;
  v_lista := public.items_de_pase(v.origen_id, p_items);
  perform public.despachar_items(v, v_lista);
  update public.pases
  set items = v_lista, unidades = (select sum((i ->> 'cantidad')::integer) from jsonb_array_elements(v_lista) i),
      estado = 'enviado', enviado_en = now(), enviado_por = (select auth.uid()),
      respuesta = nullif(left(trim(coalesce(p_respuesta, '')), 200), '')
  where id = v.id;
  return (select unidades from public.pases where id = v.id);
end;
$$;
revoke execute on function public.despachar_pedido(bigint, bigint, jsonb, text) from public, anon;
grant execute on function public.despachar_pedido(bigint, bigint, jsonb, text) to authenticated;

-- 2b. Rechazar un pedido (no toca stock).
create function public.rechazar_pedido(p_local bigint, p_pase bigint, p_respuesta text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.pases;
begin
  select * into v from public.pases where id = p_pase for update;
  if not found then
    raise exception 'Pedido no encontrado';
  end if;
  perform public.controlar_lado(p_local, v.origen_id);
  if v.estado <> 'pedido' then
    raise exception 'Este pedido ya se respondió';
  end if;
  update public.pases set estado = 'rechazado', respuesta = nullif(left(trim(coalesce(p_respuesta, '')), 200), ''), enviado_por = (select auth.uid()), enviado_en = now()
  where id = v.id;
end;
$$;
revoke execute on function public.rechazar_pedido(bigint, bigint, text) from public, anon;
grant execute on function public.rechazar_pedido(bigint, bigint, text) to authenticated;

-- 3. Recibir lo que mandaron: sube el stock propio (crea el producto si falta).
create function public.recibir_pase(p_local bigint, p_pase bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.pases;
  i jsonb;
  p public.productos;
  v_aca bigint;
  v_origen text;
begin
  select * into v from public.pases where id = p_pase for update;
  if not found then
    raise exception 'Envío no encontrado';
  end if;
  perform public.controlar_lado(p_local, v.destino_id);
  if v.estado <> 'enviado' then
    raise exception 'Este envío ya se recibió o se canceló';
  end if;
  v_origen := (select nombre from public.comercios where id = v.origen_id);
  for i in select * from jsonb_array_elements(v.items) loop
    select * into p from public.productos where id = (i ->> 'producto')::bigint;
    if not found then
      raise exception 'El producto "%" ya no existe en %', i ->> 'nombre', v_origen;
    end if;
    v_aca := public.producto_en(v.destino_id, p);
    if v_aca is null then
      v_aca := public.copiar_producto(v.destino_id, p);
    end if;
    perform public.mover_por_pase(v_aca, (i ->> 'cantidad')::integer, 'Recibido de ' || v_origen);
  end loop;
  update public.pases set estado = 'recibido', recibido_en = now(), recibido_por = (select auth.uid()) where id = v.id;
  return v.unidades;
end;
$$;
revoke execute on function public.recibir_pase(bigint, bigint) from public, anon;
grant execute on function public.recibir_pase(bigint, bigint) to authenticated;

-- Cancelar: el que pidió, mientras sigue pedido; o el que envió, mientras no
-- se recibió (la mercadería vuelve a su stock).
create function public.cancelar_pase(p_local bigint, p_pase bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.pases;
  i jsonb;
  v_destino text;
begin
  select * into v from public.pases where id = p_pase for update;
  if not found then
    raise exception 'Pase no encontrado';
  end if;
  if v.estado = 'pedido' then
    perform public.controlar_lado(p_local, v.destino_id);
  elsif v.estado = 'enviado' then
    perform public.controlar_lado(p_local, v.origen_id);
    v_destino := (select nombre from public.comercios where id = v.destino_id);
    for i in select * from jsonb_array_elements(v.items) loop
      perform public.mover_por_pase((i ->> 'producto')::bigint, (i ->> 'cantidad')::integer, 'Volvió: envío a ' || v_destino || ' cancelado');
    end loop;
  else
    raise exception 'Este pase ya terminó';
  end if;
  update public.pases set estado = 'cancelado' where id = v.id;
end;
$$;
revoke execute on function public.cancelar_pase(bigint, bigint) from public, anon;
grant execute on function public.cancelar_pase(bigint, bigint) to authenticated;
