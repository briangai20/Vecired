-- Roturas y pérdidas (2026-12-19): anotar lo que se rompe, se pierde, se
-- roba, se usa en el local o se tira por vencido, y cuánta plata se pierde.
--
-- 1. perdidas: cada pérdida con su tipo, la cantidad y lo que valía (el costo
--    de compra de ese momento y, por si no hay costo cargado, el precio de
--    venta). La ve quien maneja productos (igual que los costos de compra);
--    se anota solo con registrar_perdida.
-- 2. registrar_perdida: anota la pérdida y baja el stock (motivo "perdida" en
--    el historial). Si el dueño protegió los cambios de stock, pide su código.
-- 3. retirar_vencimiento: lo que se tira por vencido también queda como
--    pérdida (tipo "vencido").

alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra', 'vencido', 'conteo', 'perdida'));

-- ---------------------------------------------------------------------
-- 1. Pérdidas
-- ---------------------------------------------------------------------
create table public.perdidas (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  producto_nombre text not null,
  cantidad integer not null check (cantidad between 1 and 99999),
  tipo text not null check (tipo in ('rotura', 'robo', 'perdida', 'vencido', 'uso', 'otro')),
  costo_unitario numeric(12, 2), -- lo que se pagó al proveedor (si estaba cargado)
  precio_unitario numeric(12, 2), -- el precio de venta de ese momento
  nota text check (length(nota) <= 200),
  autor_id uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now()
);
create index on public.perdidas (comercio_id, creada_en desc);
create index on public.perdidas (producto_id);
create index on public.perdidas (autor_id);
alter table public.perdidas enable row level security;
create policy "perdidas: ver" on public.perdidas for select to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.perdidas from anon, authenticated;
grant select on public.perdidas to authenticated;

-- Anota la pérdida (uso interno: la llaman registrar_perdida y retirar_vencimiento).
create function public.anotar_perdida(p_producto public.productos, p_cantidad integer, p_tipo text, p_nota text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.perdidas (comercio_id, producto_id, producto_nombre, cantidad, tipo, costo_unitario, precio_unitario, nota, autor_id)
  values (
    p_producto.comercio_id, p_producto.id, p_producto.nombre, p_cantidad, p_tipo,
    (select pc.precio from public.precios_compra pc where pc.producto_id = p_producto.id),
    p_producto.precio,
    nullif(left(trim(coalesce(p_nota, '')), 200), ''),
    (select auth.uid())
  );
$$;
revoke execute on function public.anotar_perdida(public.productos, integer, text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Registrar una pérdida
-- ---------------------------------------------------------------------
create function public.registrar_perdida(p_producto bigint, p_cantidad integer, p_tipo text, p_nota text default null)
returns integer -- cómo quedó el stock (null si el producto no lleva cantidad exacta)
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.productos;
begin
  select * into p from public.productos where id = p_producto for update;
  if not found or not public.puede_en(p.comercio_id, 'productos') then
    raise exception 'Producto no encontrado';
  end if;
  if p_cantidad is null or p_cantidad < 1 or p_cantidad > 99999 then
    raise exception 'Decí cuántas unidades se perdieron';
  end if;
  if p_tipo is null or p_tipo not in ('rotura', 'robo', 'perdida', 'vencido', 'uso', 'otro') then
    raise exception 'Elegí qué pasó';
  end if;
  if p.modo = 'exacto' then
    perform public.exigir_codigo(p.comercio_id, 'stock', format('Pérdida (%s): −%s %s', p_tipo, p_cantidad, p.nombre));
  end if;

  perform public.anotar_perdida(p, p_cantidad, p_tipo, p_nota);
  if p.modo = 'exacto' then
    perform set_config('vecired.motivo', 'perdida', true);
    update public.productos set stock = coalesce(stock, 0) - p_cantidad, actualizado_en = now() where id = p.id
    returning stock into p.stock;
    perform set_config('vecired.motivo', '', true);
    return p.stock;
  end if;
  return null;
end;
$$;
revoke execute on function public.registrar_perdida(bigint, integer, text, text) from public, anon;
grant execute on function public.registrar_perdida(bigint, integer, text, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Lo que se tira por vencido también es pérdida
-- ---------------------------------------------------------------------
create or replace function public.retirar_vencimiento(p_id bigint, p_tirar boolean default false, p_cantidad integer default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.vencimientos;
  v_cant integer;
  p public.productos;
begin
  select * into v from public.vencimientos where id = p_id for update;
  if not found or not public.puede_en(v.comercio_id, 'productos') then
    raise exception 'Vencimiento no encontrado';
  end if;
  if v.retirado_en is not null then
    return;
  end if;
  if p_tirar then
    v_cant := coalesce(p_cantidad, v.cantidad);
    if v_cant is null or v_cant < 1 or v_cant > 99999 then
      raise exception 'Decí cuántas unidades tiraste';
    end if;
    select * into p from public.productos where id = v.producto_id and comercio_id = v.comercio_id;
    if found then
      perform public.anotar_perdida(p, v_cant, 'vencido', null);
    end if;
    perform set_config('vecired.motivo', 'vencido', true);
    update public.productos set stock = greatest(0, coalesce(stock, 0) - v_cant)
    where id = v.producto_id and comercio_id = v.comercio_id and modo = 'exacto';
    perform set_config('vecired.motivo', '', true);
  end if;
  update public.vencimientos set retirado_en = now() where id = v.id;
end;
$$;
