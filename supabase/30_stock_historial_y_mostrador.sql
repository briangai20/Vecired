-- Gestión de stock, etapa 1: historial de cada cambio de stock y venta de mostrador.
--
-- 1. stock_movimientos: cada vez que cambia el stock de un producto queda
--    anotado quién, cuándo, cuánto y por qué (venta en el local, reserva de
--    VeciRed, devolución, cambio a mano). Lo anota un disparador en productos,
--    así ningún camino que toque el stock se queda sin registro.
-- 2. ventas y venta_items: las ventas del mostrador, con número por comercio.
-- 3. registrar_venta() y anular_venta(): la única forma de vender o anular.
--    Bajan (o devuelven) el mismo stock que usan las reservas de la web.
--
-- El stock de un producto sigue siendo "lo disponible": lo que ya está
-- separado para una reserva aceptada no cuenta (eso ya era así).

-- ---------------------------------------------------------------------
-- 1. Historial de movimientos
-- ---------------------------------------------------------------------
create table public.stock_movimientos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  producto_nombre text not null,
  cantidad integer not null,          -- + entra, − sale
  stock_resultante integer,           -- cómo quedó después
  motivo text not null check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial')),
  venta_id bigint,
  autor_id uuid references auth.users (id) on delete set null,
  nota text check (length(nota) <= 300),
  creado_en timestamptz not null default now()
);
create index on public.stock_movimientos (comercio_id, creado_en desc);
create index on public.stock_movimientos (producto_id, creado_en desc);
alter table public.stock_movimientos enable row level security;
create policy "movimientos: ver los de mi comercio" on public.stock_movimientos
  for select to authenticated using (public.es_dueno(comercio_id));
revoke insert, update, delete on public.stock_movimientos from anon, authenticated;

-- Quien cambia el stock puede decir el motivo antes (dentro de la misma operación):
--   set_config('vecired.motivo', 'venta', true) / set_config('vecired.venta', '12', true)
-- Si no dice nada, es un cambio a mano ("ajuste").
create function public.anotar_movimiento()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_antes integer := case when tg_op = 'INSERT' then 0 else coalesce(old.stock, 0) end;
  v_ahora integer := coalesce(new.stock, 0);
  v_motivo text := coalesce(nullif(current_setting('vecired.motivo', true), ''), case when tg_op = 'INSERT' then 'inicial' else 'ajuste' end);
  v_venta text := nullif(current_setting('vecired.venta', true), '');
begin
  if new.modo <> 'exacto' or v_ahora = v_antes then
    return new;
  end if;
  insert into public.stock_movimientos (comercio_id, producto_id, producto_nombre, cantidad, stock_resultante, motivo, venta_id, autor_id)
  values (new.comercio_id, new.id, new.nombre, v_ahora - v_antes, v_ahora, v_motivo, v_venta::bigint, (select auth.uid()));
  return new;
end;
$$;
revoke execute on function public.anotar_movimiento() from public, anon, authenticated;

create trigger anotar_movimiento
  after insert or update of stock on public.productos
  for each row execute function public.anotar_movimiento();

-- Las reservas dicen su motivo (mismas funciones de siempre, con una línea más).
create or replace function public.descontar_stock(p_producto bigint, p_cantidad integer)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  p public.productos;
begin
  select * into p from public.productos where id = p_producto for update;
  if not found or p.modo <> 'exacto' then
    return;
  end if;
  if coalesce(p.stock, 0) < p_cantidad then
    raise exception 'No queda stock suficiente de % (hay %)', p.nombre, coalesce(p.stock, 0);
  end if;
  perform set_config('vecired.motivo', 'reserva', true);
  update public.productos set stock = stock - p_cantidad where id = p.id;
  perform set_config('vecired.motivo', '', true);
end;
$$;

create or replace function public.devolver_stock(p_producto bigint, p_cantidad integer)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  perform set_config('vecired.motivo', 'devolucion', true);
  update public.productos
  set stock = coalesce(stock, 0) + p_cantidad
  where id = p_producto and modo = 'exacto';
  perform set_config('vecired.motivo', '', true);
end;
$$;
revoke execute on function public.descontar_stock(bigint, integer) from public, anon, authenticated;
revoke execute on function public.devolver_stock(bigint, integer) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Ventas de mostrador
-- ---------------------------------------------------------------------
create table public.ventas (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  numero integer not null,
  total numeric(12, 2) not null check (total >= 0),
  medio_pago text not null check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro')),
  autor_id uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now(),
  anulada_en timestamptz,
  anulada_por uuid references auth.users (id) on delete set null,
  unique (comercio_id, numero)
);
create index on public.ventas (comercio_id, creada_en desc);

create table public.venta_items (
  id bigint generated always as identity primary key,
  venta_id bigint not null references public.ventas (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  nombre text not null check (length(trim(nombre)) between 1 and 200),
  cantidad integer not null check (cantidad between 1 and 9999),
  precio_unitario numeric(12, 2) not null check (precio_unitario >= 0),
  sin_stock integer not null default 0 -- unidades vendidas que el sistema no tenía cargadas
);
create index on public.venta_items (venta_id);
create index on public.venta_items (producto_id);

alter table public.ventas enable row level security;
alter table public.venta_items enable row level security;
create policy "ventas: ver las de mi comercio" on public.ventas
  for select to authenticated using (public.es_dueno(comercio_id));
create policy "venta_items: ver los de mi comercio" on public.venta_items
  for select to authenticated using (exists (select 1 from public.ventas v where v.id = venta_id and public.es_dueno(v.comercio_id)));
revoke insert, update, delete on public.ventas, public.venta_items from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Vender y anular
-- ---------------------------------------------------------------------
-- p_items: [{"producto": 12, "cantidad": 2, "precio": 1500}, {"nombre": "Varios", "cantidad": 1, "precio": 300}]
-- La venta nunca se frena por stock: si el sistema tenía menos de lo que se
-- vendió, el stock queda en 0 y se anota la diferencia (para revisar).
create function public.registrar_venta(p_comercio bigint, p_items jsonb, p_medio text)
returns table (venta_id bigint, numero integer, total numeric, faltantes integer)
language plpgsql security definer set search_path = ''
as $$
declare
  v_venta bigint;
  v_numero integer;
  v_total numeric := 0;
  v_faltan integer := 0;
  it jsonb;
  p public.productos;
  v_cant integer;
  v_precio numeric;
  v_nombre text;
  v_baja integer;
begin
  if not public.es_dueno(p_comercio) then
    raise exception 'Solo el dueño del comercio puede registrar ventas';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'Demasiados productos en una venta';
  end if;
  if p_medio not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro') then
    raise exception 'Medio de pago no válido';
  end if;

  -- Número de venta del comercio, sin repetir aunque vendan dos a la vez.
  perform 1 from public.comercios where id = p_comercio for update;
  select coalesce(max(v.numero), 0) + 1 into v_numero from public.ventas v where v.comercio_id = p_comercio;
  insert into public.ventas (comercio_id, numero, total, medio_pago, autor_id)
  values (p_comercio, v_numero, 0, p_medio, (select auth.uid()))
  returning id into v_venta;

  perform set_config('vecired.motivo', 'venta', true);
  perform set_config('vecired.venta', v_venta::text, true);

  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    if v_cant is null or v_cant < 1 or v_cant > 9999 then
      raise exception 'Cantidad no válida';
    end if;
    v_baja := 0;
    if it ? 'producto' and it ->> 'producto' is not null then
      select * into p from public.productos where id = (it ->> 'producto')::bigint and comercio_id = p_comercio for update;
      if not found then
        raise exception 'Un producto de la venta no es de este comercio';
      end if;
      v_nombre := p.nombre;
      v_precio := coalesce((it ->> 'precio')::numeric, p.precio, 0);
      if p.modo = 'exacto' then
        v_baja := least(coalesce(p.stock, 0), v_cant);
        if v_baja > 0 then
          update public.productos set stock = stock - v_baja where id = p.id;
        end if;
      end if;
    else
      p := null;
      v_nombre := left(trim(coalesce(it ->> 'nombre', '')), 200);
      if v_nombre = '' then
        v_nombre := 'Varios';
      end if;
      v_precio := coalesce((it ->> 'precio')::numeric, 0);
    end if;
    if v_precio < 0 then
      raise exception 'Precio no válido';
    end if;
    insert into public.venta_items (venta_id, producto_id, nombre, cantidad, precio_unitario, sin_stock)
    values (v_venta, p.id, v_nombre, v_cant, v_precio,
            case when p.id is not null and p.modo = 'exacto' then v_cant - v_baja else 0 end);
    v_total := v_total + v_precio * v_cant;
    if p.id is not null and p.modo = 'exacto' then
      v_faltan := v_faltan + (v_cant - v_baja);
    end if;
  end loop;

  perform set_config('vecired.motivo', '', true);
  perform set_config('vecired.venta', '', true);
  update public.ventas set total = round(v_total, 2) where id = v_venta;
  return query select v_venta, v_numero, round(v_total, 2), v_faltan;
end;
$$;
revoke execute on function public.registrar_venta(bigint, jsonb, text) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text) to authenticated;

-- Anula una venta (no se borra: queda anulada) y devuelve al stock lo que había bajado.
create function public.anular_venta(p_venta bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v public.ventas;
  it public.venta_items;
begin
  select * into v from public.ventas where id = p_venta for update;
  if not found or not public.es_dueno(v.comercio_id) then
    raise exception 'Venta no encontrada';
  end if;
  if v.anulada_en is not null then
    raise exception 'La venta ya estaba anulada';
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
end;
$$;
revoke execute on function public.anular_venta(bigint) from public, anon;
grant execute on function public.anular_venta(bigint) to authenticated;
