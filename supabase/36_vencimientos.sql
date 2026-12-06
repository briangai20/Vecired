-- Vencimientos de la mercadería (2026-12-05).
--
-- Cada "vencimiento" es una tanda de un producto que vence en una fecha (con
-- cuántas unidades, si se sabe). Se cargan al registrar la compra (fecha
-- opcional en cada renglón) o a mano en Mercadería → Vencimientos. Cuando la
-- tanda ya no está (se vendió o se sacó), se marca: si se tira, el stock baja
-- con el motivo "vencido" en el historial.

create table public.vencimientos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  producto_id bigint not null references public.productos (id) on delete cascade,
  vence date not null,
  cantidad integer check (cantidad between 1 and 99999),
  compra_id bigint references public.compras (id) on delete set null,
  nota text check (length(nota) <= 120),
  retirado_en timestamptz,
  autor_id uuid references auth.users (id) on delete set null default auth.uid(),
  creado_en timestamptz not null default now()
);
create index vencimientos_pendientes on public.vencimientos (comercio_id, vence) where retirado_en is null;
create index vencimientos_producto on public.vencimientos (producto_id);
create index vencimientos_compra on public.vencimientos (compra_id) where compra_id is not null;
create index vencimientos_autor on public.vencimientos (autor_id) where autor_id is not null;

alter table public.vencimientos enable row level security;
create policy "vencimientos: ver" on public.vencimientos
  for select to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "vencimientos: cargar" on public.vencimientos
  for insert to authenticated
  with check (public.puede_en(comercio_id, 'productos') and exists (select 1 from public.productos p where p.id = producto_id and p.comercio_id = vencimientos.comercio_id));
create policy "vencimientos: cambiar" on public.vencimientos
  for update to authenticated
  using (public.puede_en(comercio_id, 'productos'))
  with check (public.puede_en(comercio_id, 'productos') and exists (select 1 from public.productos p where p.id = producto_id and p.comercio_id = vencimientos.comercio_id));
create policy "vencimientos: borrar" on public.vencimientos
  for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.vencimientos from anon;

-- Nuevo motivo del historial de stock.
alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra', 'vencido'));

-- La tanda ya no está. Con p_tirar, además baja del stock lo que se tiró
-- (p_cantidad, o lo que decía la tanda) con el motivo "vencido".
create or replace function public.retirar_vencimiento(p_id bigint, p_tirar boolean default false, p_cantidad integer default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.vencimientos;
  v_cant integer;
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
    perform set_config('vecired.motivo', 'vencido', true);
    update public.productos set stock = greatest(0, coalesce(stock, 0) - v_cant)
    where id = v.producto_id and comercio_id = v.comercio_id and modo = 'exacto';
    perform set_config('vecired.motivo', '', true);
  end if;
  update public.vencimientos set retirado_en = now() where id = v.id;
end;
$$;
revoke execute on function public.retirar_vencimiento(bigint, boolean, integer) from public, anon;
grant execute on function public.retirar_vencimiento(bigint, boolean, integer) to authenticated;

-- Compras: cada renglón puede traer "vence" (AAAA-MM-DD) y queda anotada la tanda.
create or replace function public.registrar_compra(p_comercio bigint, p_proveedor bigint, p_remito text, p_items jsonb)
returns bigint
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_compra bigint;
  v_total numeric := 0;
  it jsonb;
  p public.productos;
  v_cant integer;
  v_costo numeric;
  v_vence date;
begin
  if not public.puede_en(p_comercio, 'productos') then
    raise exception 'No tenés permiso para cargar compras';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La compra no tiene productos';
  end if;
  if jsonb_array_length(p_items) > 300 then
    raise exception 'Demasiados productos en una compra';
  end if;
  if p_proveedor is not null and not exists (select 1 from public.proveedores where id = p_proveedor and comercio_id = p_comercio) then
    raise exception 'El proveedor no es de este comercio';
  end if;
  insert into public.compras (comercio_id, proveedor_id, remito, autor_id)
  values (p_comercio, p_proveedor, nullif(left(trim(coalesce(p_remito, '')), 40), ''), (select auth.uid()))
  returning id into v_compra;

  perform set_config('vecired.motivo', 'compra', true);
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    v_costo := coalesce((it ->> 'costo')::numeric, 0);
    if v_cant is null or v_cant < 1 or v_cant > 99999 then
      raise exception 'Cantidad no válida';
    end if;
    if v_costo < 0 then
      raise exception 'Costo no válido';
    end if;
    v_vence := null;
    if nullif(it ->> 'vence', '') is not null then
      begin
        v_vence := (it ->> 'vence')::date;
      exception when others then
        raise exception 'Fecha de vencimiento no válida';
      end;
      if v_vence < current_date - 365 or v_vence > current_date + 3650 then
        raise exception 'Fecha de vencimiento no válida';
      end if;
    end if;
    select * into p from public.productos where id = (it ->> 'producto')::bigint and comercio_id = p_comercio for update;
    if not found then
      raise exception 'Un producto de la compra no es de este comercio';
    end if;
    update public.productos
    set stock = coalesce(case when modo = 'exacto' then stock end, 0) + v_cant,
        modo = 'exacto',
        proveedor_id = coalesce(proveedor_id, p_proveedor)
    where id = p.id;
    insert into public.compra_items (compra_id, producto_id, nombre, cantidad, costo_unitario)
    values (v_compra, p.id, p.nombre, v_cant, v_costo);
    if v_vence is not null then
      insert into public.vencimientos (comercio_id, producto_id, vence, cantidad, compra_id, autor_id)
      values (p_comercio, p.id, v_vence, v_cant, v_compra, (select auth.uid()));
    end if;
    v_total := v_total + v_cant * v_costo;
  end loop;
  perform set_config('vecired.motivo', '', true);
  update public.compras set total = round(v_total, 2) where id = v_compra;
  return v_compra;
end;
$$;
