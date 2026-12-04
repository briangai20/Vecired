-- Devoluciones de ventas del mostrador (2026-12-04).
--
-- Hasta ahora una venta solo se podía anular entera. Con esto se puede
-- devolver una parte (o todo) de una venta: qué productos y cuántos, si vuelven
-- al stock (si el producto está sano) y cómo se le devuelve la plata (por el
-- mismo medio u otro, o a la cuenta del cliente: si la venta fue fiada, baja
-- lo que debe). La venta queda como estaba y la devolución se anota aparte,
-- con su fecha: así la caja del día en que se devolvió descuenta esa plata.
-- Una venta con devoluciones ya no se puede anular (se devolvería dos veces).

create table public.devoluciones (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  total numeric(12, 2) not null check (total >= 0),
  -- 'cuenta': no sale plata de la caja, se descuenta de la cuenta del cliente.
  medio_pago text not null check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'cuenta')),
  motivo text check (length(motivo) <= 200),
  autor_id uuid references auth.users (id) on delete set null default auth.uid(),
  creada_en timestamptz not null default now()
);
create index devoluciones_comercio_fecha on public.devoluciones (comercio_id, creada_en);
create index devoluciones_venta on public.devoluciones (venta_id);
create index devoluciones_autor on public.devoluciones (autor_id) where autor_id is not null;

create table public.devolucion_items (
  id bigint generated always as identity primary key,
  devolucion_id bigint not null references public.devoluciones (id) on delete cascade,
  venta_item_id bigint not null references public.venta_items (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  nombre text not null,
  cantidad integer not null check (cantidad > 0),
  precio_unitario numeric(12, 2) not null,
  al_stock boolean not null default false
);
create index devolucion_items_devolucion on public.devolucion_items (devolucion_id);
create index devolucion_items_venta_item on public.devolucion_items (venta_item_id);
create index devolucion_items_producto on public.devolucion_items (producto_id) where producto_id is not null;

alter table public.devoluciones enable row level security;
alter table public.devolucion_items enable row level security;
create policy "devoluciones: ver las de mi comercio" on public.devoluciones
  for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "devolucion_items: ver los de mi comercio" on public.devolucion_items
  for select to authenticated using (exists (select 1 from public.devoluciones d where d.id = devolucion_id and public.puede_en(d.comercio_id, 'vender')));
-- Se crean solo con devolver_venta.
revoke insert, update, delete on public.devoluciones, public.devolucion_items from anon, authenticated;

-- En la cuenta del cliente la devolución es un movimiento más (en negativo).
alter table public.cuenta_movimientos drop constraint cuenta_movimientos_tipo_check;
alter table public.cuenta_movimientos add constraint cuenta_movimientos_tipo_check check (tipo in ('fiado', 'pago', 'anulacion', 'devolucion'));

-- p_items: [{ "item": id de venta_items, "cantidad": n, "stock": true|false }]
create or replace function public.devolver_venta(p_venta bigint, p_items jsonb, p_medio text, p_motivo text default null)
returns table (devolucion_id bigint, total numeric)
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.ventas;
  vi public.venta_items;
  it jsonb;
  v_dev bigint;
  v_cant integer;
  v_queda integer;
  v_total numeric := 0;
  v_medio text := p_medio;
  v_motivo text := nullif(left(trim(coalesce(p_motivo, '')), 200), '');
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or not public.puede_en(v.comercio_id, 'productos') then
    raise exception 'Venta no encontrada';
  end if;
  if v.anulada_en is not null then
    raise exception 'La venta está anulada';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Elegí qué productos te devuelven';
  end if;
  -- Lo fiado vuelve siempre a la cuenta (baja lo que debe).
  if v.medio_pago = 'fiado' then
    v_medio := 'cuenta';
  end if;
  if v_medio not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'cuenta') then
    raise exception 'Elegí cómo le devolvés la plata';
  end if;
  if v_medio = 'cuenta' and v.cliente_id is null then
    raise exception 'La venta no tiene cliente: devolvé la plata por otro medio';
  end if;

  insert into public.devoluciones (comercio_id, venta_id, total, medio_pago, motivo, autor_id)
  values (v.comercio_id, v.id, 0, v_medio, v_motivo, (select auth.uid()))
  returning id into v_dev;

  perform set_config('vecired.motivo', 'devolucion', true);
  perform set_config('vecired.venta', v.id::text, true);
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    if v_cant is null or v_cant < 1 then
      continue;
    end if;
    select * into vi from public.venta_items where id = (it ->> 'item')::bigint and venta_id = v.id for update;
    if not found then
      raise exception 'Un producto no es de esta venta';
    end if;
    v_queda := vi.cantidad - coalesce((select sum(di.cantidad) from public.devolucion_items di where di.venta_item_id = vi.id), 0);
    if v_cant > v_queda then
      raise exception 'De % quedan % para devolver (elegiste %)', vi.nombre, v_queda, v_cant;
    end if;
    insert into public.devolucion_items (devolucion_id, venta_item_id, producto_id, nombre, cantidad, precio_unitario, al_stock)
    values (v_dev, vi.id, vi.producto_id, vi.nombre, v_cant, vi.precio_unitario, coalesce((it ->> 'stock')::boolean, false) and vi.producto_id is not null);
    if coalesce((it ->> 'stock')::boolean, false) and vi.producto_id is not null then
      update public.productos set stock = coalesce(stock, 0) + v_cant
      where id = vi.producto_id and comercio_id = v.comercio_id and modo = 'exacto';
    end if;
    v_total := v_total + vi.precio_unitario * v_cant;
  end loop;
  perform set_config('vecired.motivo', '', true);
  perform set_config('vecired.venta', '', true);

  if not exists (select 1 from public.devolucion_items di where di.devolucion_id = v_dev) then
    raise exception 'Elegí qué productos te devuelven';
  end if;
  v_total := round(v_total, 2);
  update public.devoluciones set total = v_total where id = v_dev;
  if v_medio = 'cuenta' then
    insert into public.cuenta_movimientos (comercio_id, cliente_id, tipo, monto, venta_id, nota, autor_id)
    values (v.comercio_id, v.cliente_id, 'devolucion', -v_total, v.id, 'Devolución de la venta N.º ' || lpad(v.numero::text, 5, '0'), (select auth.uid()));
  end if;
  return query select v_dev, v_total;
end;
$$;
revoke execute on function public.devolver_venta(bigint, jsonb, text, text) from public, anon;
grant execute on function public.devolver_venta(bigint, jsonb, text, text) to authenticated;

-- Anular: igual que antes, pero no si ya tiene devoluciones.
create or replace function public.anular_venta(p_venta bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.ventas;
  it public.venta_items;
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or not public.puede_en(v.comercio_id, 'productos') then
    raise exception 'Venta no encontrada';
  end if;
  if v.anulada_en is not null then
    raise exception 'La venta ya estaba anulada';
  end if;
  if exists (select 1 from public.devoluciones d where d.venta_id = v.id) then
    raise exception 'La venta ya tiene devoluciones: devolvé lo que falta en vez de anularla';
  end if;
  perform set_config('vecired.motivo', 'venta_anulada', true);
  perform set_config('vecired.venta', v.id::text, true);
  for it in select * from public.venta_items where venta_id = v.id and producto_id is not null loop
    update public.productos
    set stock = coalesce(stock, 0) + (it.cantidad - it.sin_stock)
    where id = it.producto_id and modo = 'exacto' and it.cantidad - it.sin_stock > 0;
  end loop;
  perform set_config('vecired.motivo', '', true);
  perform set_config('vecired.venta', '', true);
  update public.ventas set anulada_en = now(), anulada_por = (select auth.uid()) where id = v.id;
  if v.medio_pago = 'fiado' and v.cliente_id is not null then
    insert into public.cuenta_movimientos (comercio_id, cliente_id, tipo, monto, venta_id, nota, autor_id)
    values (v.comercio_id, v.cliente_id, 'anulacion', -v.total, v.id, 'Anulación de la venta N.º ' || lpad(v.numero::text, 5, '0'), (select auth.uid()));
  end if;
end;
$$;

-- Resumen de ventas (estadísticas y resumen de la semana): descuenta lo que se
-- devolvió en el lapso (por la fecha de la devolución), del total, del medio
-- con que se había pagado la venta y de cada producto. Suma 'devuelto'.
create or replace function public.resumen_ventas(p_comercio bigint, p_desde timestamptz, p_hasta timestamptz default 'infinity')
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with v as (
    select id, total, medio_pago from public.ventas
    where comercio_id = p_comercio and anulada_en is null and creada_en >= p_desde and creada_en < p_hasta
      and public.puede_leer(p_comercio, 'vender')
  ),
  d as (
    select d.id, d.total, ve.medio_pago from public.devoluciones d join public.ventas ve on ve.id = d.venta_id
    where d.comercio_id = p_comercio and d.creada_en >= p_desde and d.creada_en < p_hasta and ve.anulada_en is null
      and public.puede_leer(p_comercio, 'vender')
  ),
  i as (
    select vi.id, vi.producto_id, vi.nombre, vi.cantidad, vi.cantidad * vi.precio_unitario importe
    from public.venta_items vi join v on v.id = vi.venta_id
    union all
    select vi.id, di.producto_id, di.nombre, -di.cantidad, -di.cantidad * di.precio_unitario
    from public.devolucion_items di join d on d.id = di.devolucion_id join public.venta_items vi on vi.id = di.venta_item_id
  )
  select jsonb_build_object(
    'cantidad', (select count(*) from v),
    'total', (select coalesce(sum(total), 0) from v) - (select coalesce(sum(total), 0) from d),
    'devuelto', (select coalesce(sum(total), 0) from d),
    'por_medio', coalesce((select jsonb_agg(jsonb_build_object('medio', medio_pago, 'total', t) order by t desc)
      from (
        select medio_pago, sum(t) t from (
          select medio_pago, total t from v
          union all
          select medio_pago, -total from d
        ) x group by medio_pago having sum(t) <> 0
      ) m), '[]'::jsonb),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'nombre', nombre, 'unidades', unidades, 'vendido', vendido))
      from (
        select producto_id, (array_agg(nombre order by id))[1] nombre, sum(cantidad) unidades, sum(importe) vendido
        from i group by producto_id, case when producto_id is null then nombre end
        having sum(cantidad) <> 0 or sum(importe) <> 0
      ) p), '[]'::jsonb)
  );
$$;
