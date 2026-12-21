-- Sucursales (2026-12-21): un dueño con varios locales. Cada sucursal es un
-- comercio propio (su dirección en el mapa, su stock, su caja, su equipo y su
-- revisión), del mismo dueño. Esto suma:
--
-- 1. pases: mercadería que se pasa de un local a otro. Baja el stock en uno y
--    lo sube en el otro de una vez (en el historial, "Pase entre locales").
--    El producto se busca en el otro local por código o por nombre, medida y
--    color; si no está, se crea igual (con su precio y su costo).
-- 2. copiar_catalogo: al abrir una sucursal, copia los productos de otro local
--    (sin stock) con sus costos.
-- 3. El historial de stock guarda una nota opcional (vecired.nota): en los
--    pases dice a qué local fue o de cuál vino.

alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra', 'vencido', 'conteo', 'perdida', 'pase'));

create or replace function public.anotar_movimiento()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_antes integer := case when tg_op = 'INSERT' then 0 else coalesce(old.stock, 0) end;
  v_ahora integer := coalesce(new.stock, 0);
  v_motivo text := coalesce(nullif(current_setting('vecired.motivo', true), ''), case when tg_op = 'INSERT' then 'inicial' else 'ajuste' end);
  v_venta text := nullif(current_setting('vecired.venta', true), '');
  v_nota text := nullif(current_setting('vecired.nota', true), '');
begin
  if new.modo <> 'exacto' or v_ahora = v_antes then
    return new;
  end if;
  insert into public.stock_movimientos (comercio_id, producto_id, producto_nombre, cantidad, stock_resultante, motivo, venta_id, autor_id, nota)
  values (new.comercio_id, new.id, new.nombre, v_ahora - v_antes, v_ahora, v_motivo, v_venta::bigint, (select auth.uid()), left(v_nota, 200));
  return new;
end;
$$;

-- ¿Son locales del mismo dueño (y el destino sigue abierto)?
create function public.mismo_dueno(p_a bigint, p_b bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.comercios a join public.comercios b on b.dueno_id = a.dueno_id
    where a.id = p_a and b.id = p_b and a.id <> b.id and a.dado_de_baja_en is null and b.dado_de_baja_en is null
  );
$$;
revoke execute on function public.mismo_dueno(bigint, bigint) from public, anon, authenticated; -- solo la usan las funciones de acá

-- El mismo producto en otro local: por código, o por nombre, medida y color.
create function public.producto_en(p_comercio bigint, p_producto public.productos)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select x.id from public.productos x
      where x.comercio_id = p_comercio and nullif(trim(p_producto.codigo), '') is not null and x.codigo = p_producto.codigo
      order by x.activo desc, x.id limit 1),
    (select x.id from public.productos x
      where x.comercio_id = p_comercio
        and lower(trim(x.nombre)) = lower(trim(p_producto.nombre))
        and lower(coalesce(trim(x.medida), '')) = lower(coalesce(trim(p_producto.medida), ''))
        and lower(coalesce(trim(x.color), '')) = lower(coalesce(trim(p_producto.color), ''))
      order by x.activo desc, x.id limit 1)
  );
$$;
revoke execute on function public.producto_en(bigint, public.productos) from public, anon, authenticated;

-- Crea en otro local una copia del producto (sin stock), con su costo.
create function public.copiar_producto(p_comercio bigint, p_producto public.productos)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id bigint;
begin
  insert into public.productos (comercio_id, codigo, nombre, marca, grupo, descripcion, precio, modo, stock, semaforo, foto_url, activo, fotos, medida, material, stock_minimo, color)
  values (p_comercio, p_producto.codigo, p_producto.nombre, p_producto.marca, p_producto.grupo, p_producto.descripcion, p_producto.precio, p_producto.modo,
    case when p_producto.modo = 'exacto' then 0 end, p_producto.semaforo, p_producto.foto_url, p_producto.activo, p_producto.fotos,
    p_producto.medida, p_producto.material, p_producto.stock_minimo, p_producto.color)
  returning id into v_id;
  insert into public.precios_compra (producto_id, comercio_id, precio)
  select v_id, p_comercio, pc.precio from public.precios_compra pc where pc.producto_id = p_producto.id;
  return v_id;
end;
$$;
revoke execute on function public.copiar_producto(bigint, public.productos) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 1. Pases de mercadería entre locales
-- ---------------------------------------------------------------------
create table public.pases (
  id bigint generated always as identity primary key,
  origen_id bigint not null references public.comercios (id) on delete cascade,
  destino_id bigint not null references public.comercios (id) on delete cascade,
  items jsonb not null, -- [{producto, destino, nombre, cantidad}]
  unidades integer not null,
  nota text check (length(nota) <= 200),
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.pases (origen_id, creado_en desc);
create index on public.pases (destino_id, creado_en desc);
create index on public.pases (autor_id);
alter table public.pases enable row level security;
create policy "pases: ver" on public.pases for select to authenticated
  using (public.puede_en(origen_id, 'productos') or public.puede_en(destino_id, 'productos'));
revoke all on public.pases from anon, authenticated;
grant select on public.pases to authenticated;

create function public.pasar_mercaderia(p_origen bigint, p_destino bigint, p_items jsonb, p_nota text default null)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_origen text;
  v_destino text;
  v_item jsonb;
  v_cant integer;
  p public.productos;
  v_otro bigint;
  v_lista jsonb := '[]'::jsonb;
  v_unidades integer := 0;
  v_id bigint;
begin
  if not public.mismo_dueno(p_origen, p_destino) then
    raise exception 'Elegí otro local tuyo';
  end if;
  if not public.puede_en(p_origen, 'productos') or not public.puede_en(p_destino, 'productos') then
    raise exception 'No tenés permiso para manejar la mercadería de los dos locales';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 500 then
    raise exception 'Elegí qué mercadería pasar';
  end if;
  select nombre into v_origen from public.comercios where id = p_origen;
  select nombre into v_destino from public.comercios where id = p_destino;
  select coalesce(sum((i ->> 'cantidad')::integer), 0) into v_unidades from jsonb_array_elements(p_items) i;
  perform public.exigir_codigo(p_origen, 'stock', format('Pase a %s: %s unidades', v_destino, v_unidades));

  for v_item in select * from jsonb_array_elements(p_items) loop
    v_cant := (v_item ->> 'cantidad')::integer;
    if v_cant is null or v_cant < 1 or v_cant > 99999 then
      raise exception 'Revisá las cantidades';
    end if;
    select * into p from public.productos where id = (v_item ->> 'producto')::bigint and comercio_id = p_origen for update;
    if not found then
      raise exception 'Producto no encontrado';
    end if;
    v_otro := public.producto_en(p_destino, p);
    if v_otro is null then
      v_otro := public.copiar_producto(p_destino, p);
    end if;

    perform set_config('vecired.motivo', 'pase', true);
    perform set_config('vecired.nota', 'A ' || v_destino, true);
    update public.productos set stock = coalesce(stock, 0) - v_cant, actualizado_en = now() where id = p.id and modo = 'exacto';
    perform set_config('vecired.nota', 'De ' || v_origen, true);
    update public.productos set stock = coalesce(stock, 0) + v_cant, actualizado_en = now() where id = v_otro and modo = 'exacto';
    perform set_config('vecired.motivo', '', true);
    perform set_config('vecired.nota', '', true);

    v_lista := v_lista || jsonb_build_object('producto', p.id, 'destino', v_otro, 'nombre', p.nombre, 'cantidad', v_cant);
  end loop;

  insert into public.pases (origen_id, destino_id, items, unidades, nota, autor_id)
  values (p_origen, p_destino, v_lista, v_unidades, nullif(left(trim(coalesce(p_nota, '')), 200), ''), (select auth.uid()))
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.pasar_mercaderia(bigint, bigint, jsonb, text) from public, anon;
grant execute on function public.pasar_mercaderia(bigint, bigint, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Copiar el catálogo a una sucursal nueva (solo el dueño de los dos)
-- ---------------------------------------------------------------------
create function public.copiar_catalogo(p_origen bigint, p_destino bigint)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.productos;
  v_copiados integer := 0;
begin
  if not public.mismo_dueno(p_origen, p_destino)
     or not exists (select 1 from public.comercios where id = p_destino and dueno_id = (select auth.uid())) then
    raise exception 'Elegí otro local tuyo';
  end if;
  for p in select * from public.productos where comercio_id = p_origen and activo order by id limit 5000 loop
    if public.producto_en(p_destino, p) is null then
      perform public.copiar_producto(p_destino, p);
      v_copiados := v_copiados + 1;
    end if;
  end loop;
  return v_copiados;
end;
$$;
revoke execute on function public.copiar_catalogo(bigint, bigint) from public, anon;
grant execute on function public.copiar_catalogo(bigint, bigint) to authenticated;
