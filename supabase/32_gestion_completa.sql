-- Gestión del comercio, etapa 2: lo que el comerciante pidió el 2026-12-02.
--
-- 1. Stock mínimo y proveedor de cada producto, y aviso "hay que reponer"
--    (campanita y push al dueño) cuando un producto baja de su mínimo.
-- 2. Proveedores y compras (ingresos de mercadería): el stock sube solo.
-- 3. Clientes y fiado (cuenta corriente): vender fiado desde el mostrador y
--    cobrar de a poco.
-- 4. Caja: gastos, retiros e ingresos de plata, y cierres de caja.
-- 5. Tareas del día: tareas que se repiten y quién las hizo.
--
-- Permisos con puede_en (31_equipo.sql): 'vender' (todo el equipo),
-- 'productos' (dueño, encargado o a quien se lo den) y 'numeros' (dueño o a
-- quien se lo den).

-- ---------------------------------------------------------------------
-- 2 (primero, porque productos la referencia). Proveedores
-- ---------------------------------------------------------------------
create table public.proveedores (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  contacto text check (length(contacto) <= 60),
  whatsapp text check (length(whatsapp) <= 30),
  dias smallint[] not null default '{}', -- días que pasa: 0 domingo … 6 sábado
  nota text check (length(nota) <= 200),
  creado_en timestamptz not null default now()
);
create index on public.proveedores (comercio_id);
alter table public.proveedores enable row level security;
create policy "proveedores: ver" on public.proveedores for select to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "proveedores: cargar" on public.proveedores for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "proveedores: cambiar" on public.proveedores for update to authenticated using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "proveedores: borrar" on public.proveedores for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.proveedores from anon;

-- ---------------------------------------------------------------------
-- 1. Stock mínimo, proveedor y aviso de reposición
-- ---------------------------------------------------------------------
alter table public.productos
  add column stock_minimo integer check (stock_minimo between 0 and 99999),
  add column proveedor_id bigint references public.proveedores (id) on delete set null;
create index on public.productos (proveedor_id);

-- Cuando el stock de un producto baja hasta su mínimo (o se termina, si no
-- tiene mínimo), le avisamos al dueño. Solo al cruzar la línea: no repite el
-- aviso con cada venta mientras siga bajo.
create function public.avisar_reponer()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_umbral integer := coalesce(new.stock_minimo, 0);
  v_dueno uuid;
begin
  if new.modo <> 'exacto' or new.stock is null or old.stock is null then
    return new;
  end if;
  if not (old.stock > v_umbral and new.stock <= v_umbral) then
    return new;
  end if;
  select dueno_id into v_dueno from public.comercios where id = new.comercio_id;
  if v_dueno is null then
    return new;
  end if;
  insert into public.notificaciones (usuario_id, titulo, cuerpo, enlace, tono, categoria)
  values (
    v_dueno,
    case when new.stock <= 0 then 'Se terminó ' || new.nombre else 'Hay que reponer ' || new.nombre end,
    case when new.stock <= 0 then 'No queda stock.' else 'Quedan ' || new.stock || ' (tu mínimo es ' || v_umbral || ').' end
      || ' Miralo en Qué reponer.',
    '/panel/reponer',
    'accion',
    'cuenta'
  );
  return new;
end;
$$;
revoke execute on function public.avisar_reponer() from public, anon, authenticated;

create trigger avisar_reponer
  after update of stock on public.productos
  for each row execute function public.avisar_reponer();

-- El historial de stock suma el motivo "compra".
alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra'));

-- ---------------------------------------------------------------------
-- 2. Compras (ingresos de mercadería)
-- ---------------------------------------------------------------------
create table public.compras (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  proveedor_id bigint references public.proveedores (id) on delete set null,
  remito text check (length(remito) <= 40),
  total numeric(12, 2) not null default 0 check (total >= 0),
  autor_id uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now()
);
create index on public.compras (comercio_id, creada_en desc);
create table public.compra_items (
  id bigint generated always as identity primary key,
  compra_id bigint not null references public.compras (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  nombre text not null,
  cantidad integer not null check (cantidad between 1 and 99999),
  costo_unitario numeric(12, 2) not null check (costo_unitario >= 0)
);
create index on public.compra_items (compra_id);
create index on public.compra_items (producto_id);
alter table public.compras enable row level security;
alter table public.compra_items enable row level security;
create policy "compras: ver" on public.compras for select to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "compra_items: ver" on public.compra_items for select to authenticated
  using (exists (select 1 from public.compras c where c.id = compra_id and public.puede_en(c.comercio_id, 'productos')));
revoke all on public.compras, public.compra_items from anon;
revoke insert, update, delete on public.compras, public.compra_items from authenticated;

-- p_items: [{"producto": 12, "cantidad": 10, "costo": 800}]
-- Suma al stock (los productos sin cantidad exacta pasan a tenerla) y queda en el historial.
create function public.registrar_compra(p_comercio bigint, p_proveedor bigint, p_remito text, p_items jsonb)
returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  v_compra bigint;
  v_total numeric := 0;
  it jsonb;
  p public.productos;
  v_cant integer;
  v_costo numeric;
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
    v_total := v_total + v_cant * v_costo;
  end loop;
  perform set_config('vecired.motivo', '', true);
  update public.compras set total = round(v_total, 2) where id = v_compra;
  return v_compra;
end;
$$;
revoke execute on function public.registrar_compra(bigint, bigint, text, jsonb) from public, anon;
grant execute on function public.registrar_compra(bigint, bigint, text, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Clientes y fiado
-- ---------------------------------------------------------------------
create table public.clientes (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 80),
  telefono text check (length(telefono) <= 30),
  documento text check (length(documento) <= 13),
  limite numeric(12, 2) check (limite >= 0), -- límite de fiado (null = sin límite)
  nota text check (length(nota) <= 200),
  creado_en timestamptz not null default now()
);
create index on public.clientes (comercio_id, nombre);
alter table public.clientes enable row level security;
create policy "clientes: ver" on public.clientes for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "clientes: cargar" on public.clientes for insert to authenticated with check (public.puede_en(comercio_id, 'vender'));
create policy "clientes: cambiar" on public.clientes for update to authenticated using (public.puede_en(comercio_id, 'vender')) with check (public.puede_en(comercio_id, 'vender'));
create policy "clientes: borrar" on public.clientes for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.clientes from anon;

-- Cuenta corriente: + lo que se lleva fiado, − lo que paga.
create table public.cuenta_movimientos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  cliente_id bigint not null references public.clientes (id) on delete cascade,
  tipo text not null check (tipo in ('fiado', 'pago', 'anulacion')),
  monto numeric(12, 2) not null,
  medio_pago text check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro')),
  venta_id bigint references public.ventas (id) on delete set null,
  nota text check (length(nota) <= 120),
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.cuenta_movimientos (cliente_id, creado_en);
create index on public.cuenta_movimientos (comercio_id, creado_en desc);
alter table public.cuenta_movimientos enable row level security;
create policy "cuenta: ver" on public.cuenta_movimientos for select to authenticated using (public.puede_en(comercio_id, 'vender'));
revoke all on public.cuenta_movimientos from anon;
revoke insert, update, delete on public.cuenta_movimientos from authenticated;

-- Las ventas pueden ser fiadas a un cliente.
alter table public.ventas add column cliente_id bigint references public.clientes (id) on delete set null;
alter table public.ventas drop constraint ventas_medio_pago_check;
alter table public.ventas add constraint ventas_medio_pago_check
  check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'fiado'));

-- registrar_venta con cliente (opcional; obligatorio si es fiado).
drop function public.registrar_venta(bigint, jsonb, text);
create function public.registrar_venta(p_comercio bigint, p_items jsonb, p_medio text, p_cliente bigint default null)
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
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso para registrar ventas en este comercio';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La venta no tiene productos';
  end if;
  if jsonb_array_length(p_items) > 200 then
    raise exception 'Demasiados productos en una venta';
  end if;
  if p_medio not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'fiado') then
    raise exception 'Medio de pago no válido';
  end if;
  if p_medio = 'fiado' and p_cliente is null then
    raise exception 'Para fiar, elegí el cliente';
  end if;
  if p_cliente is not null and not exists (select 1 from public.clientes where id = p_cliente and comercio_id = p_comercio) then
    raise exception 'El cliente no es de este comercio';
  end if;

  perform 1 from public.comercios where id = p_comercio for update;
  select coalesce(max(v.numero), 0) + 1 into v_numero from public.ventas v where v.comercio_id = p_comercio;
  insert into public.ventas (comercio_id, numero, total, medio_pago, autor_id, cliente_id)
  values (p_comercio, v_numero, 0, p_medio, (select auth.uid()), p_cliente)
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
  if p_medio = 'fiado' then
    insert into public.cuenta_movimientos (comercio_id, cliente_id, tipo, monto, venta_id, nota, autor_id)
    values (p_comercio, p_cliente, 'fiado', round(v_total, 2), v_venta, 'Venta N.º ' || lpad(v_numero::text, 5, '0'), (select auth.uid()));
  end if;
  return query select v_venta, v_numero, round(v_total, 2), v_faltan;
end;
$$;
revoke execute on function public.registrar_venta(bigint, jsonb, text, bigint) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text, bigint) to authenticated;

-- Al anular una venta fiada, se descuenta de la cuenta del cliente.
create or replace function public.anular_venta(p_venta bigint)
returns void
language plpgsql security definer set search_path = ''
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

-- Cobrar (todo o una parte) lo que debe un cliente.
create function public.cobrar_cliente(p_cliente bigint, p_monto numeric, p_medio text, p_nota text default null)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  c public.clientes;
begin
  select * into c from public.clientes where id = p_cliente;
  if not found or not public.puede_en(c.comercio_id, 'vender') then
    raise exception 'Cliente no encontrado';
  end if;
  if p_monto is null or p_monto <= 0 or p_monto > 99999999 then
    raise exception 'Poné cuánto pagó';
  end if;
  if p_medio not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro') then
    raise exception 'Medio de pago no válido';
  end if;
  insert into public.cuenta_movimientos (comercio_id, cliente_id, tipo, monto, medio_pago, nota, autor_id)
  values (c.comercio_id, c.id, 'pago', -round(p_monto, 2), p_medio, nullif(left(trim(coalesce(p_nota, '')), 120), ''), (select auth.uid()));
end;
$$;
revoke execute on function public.cobrar_cliente(bigint, numeric, text, text) from public, anon;
grant execute on function public.cobrar_cliente(bigint, numeric, text, text) to authenticated;

-- Saldo de cada cliente (lo que debe; negativo = tiene a favor).
create view public.saldos_clientes with (security_invoker = true) as
  select c.id as cliente_id, c.comercio_id, coalesce(sum(m.monto), 0)::numeric(12, 2) as saldo, max(m.creado_en) as ultimo_movimiento
  from public.clientes c
  left join public.cuenta_movimientos m on m.cliente_id = c.id
  group by c.id, c.comercio_id;
revoke all on public.saldos_clientes from anon;
grant select on public.saldos_clientes to authenticated;

-- ---------------------------------------------------------------------
-- 4. Caja
-- ---------------------------------------------------------------------
create table public.caja_movimientos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  tipo text not null check (tipo in ('gasto', 'retiro', 'ingreso')),
  monto numeric(12, 2) not null check (monto > 0),
  medio_pago text not null default 'efectivo' check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro')),
  concepto text not null check (length(trim(concepto)) between 1 and 120),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.caja_movimientos (comercio_id, creado_en desc);
alter table public.caja_movimientos enable row level security;
create policy "caja: ver" on public.caja_movimientos for select to authenticated using (public.puede_en(comercio_id, 'numeros'));
create policy "caja: cargar" on public.caja_movimientos for insert to authenticated
  with check (public.puede_en(comercio_id, 'numeros') and autor_id = (select auth.uid()));
create policy "caja: borrar" on public.caja_movimientos for delete to authenticated using (public.puede_en(comercio_id, 'numeros'));
revoke all on public.caja_movimientos from anon;
revoke update on public.caja_movimientos from authenticated;

create table public.caja_cierres (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  desde timestamptz not null,
  hasta timestamptz not null default now(),
  total_ventas numeric(12, 2) not null default 0,
  fondo_inicial numeric(12, 2) not null default 0 check (fondo_inicial >= 0),
  efectivo_esperado numeric(12, 2) not null default 0,
  efectivo_contado numeric(12, 2) not null check (efectivo_contado >= 0),
  deja_en_caja numeric(12, 2) not null default 0 check (deja_en_caja >= 0),
  detalle jsonb not null default '{}',
  nota text check (length(nota) <= 200),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null
);
create index on public.caja_cierres (comercio_id, hasta desc);
alter table public.caja_cierres enable row level security;
create policy "cierres: ver" on public.caja_cierres for select to authenticated using (public.puede_en(comercio_id, 'numeros'));
create policy "cierres: cargar" on public.caja_cierres for insert to authenticated
  with check (public.puede_en(comercio_id, 'numeros') and autor_id = (select auth.uid()));
revoke all on public.caja_cierres from anon;
revoke update, delete on public.caja_cierres from authenticated;

-- ---------------------------------------------------------------------
-- 5. Tareas del día
-- ---------------------------------------------------------------------
create table public.tareas (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  texto text not null check (length(trim(texto)) between 1 and 90),
  momento text not null default 'dia' check (momento in ('abrir', 'dia', 'cerrar')),
  dias smallint[], -- días de la semana (0 domingo … 6 sábado); null si es por mes
  dia_mes smallint check (dia_mes between 1 and 31),
  rol text check (rol in ('dueno', 'encargado', 'empleado')), -- null: cualquiera
  activa boolean not null default true,
  creada_en timestamptz not null default now(),
  check (dias is not null or dia_mes is not null)
);
create index on public.tareas (comercio_id);
alter table public.tareas enable row level security;
create policy "tareas: ver" on public.tareas for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "tareas: cargar" on public.tareas for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "tareas: cambiar" on public.tareas for update to authenticated using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "tareas: borrar" on public.tareas for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.tareas from anon;

create table public.tareas_hechas (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  tarea_id bigint not null references public.tareas (id) on delete cascade,
  dia date not null,
  hecha_por uuid default auth.uid() references auth.users (id) on delete set null,
  quien text, -- nombre de quien la tildó, para mostrarlo sin buscar perfiles
  hecha_en timestamptz not null default now(),
  unique (tarea_id, dia)
);
create index on public.tareas_hechas (comercio_id, dia);
alter table public.tareas_hechas enable row level security;
create policy "hechas: ver" on public.tareas_hechas for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "hechas: tildar" on public.tareas_hechas for insert to authenticated
  with check (public.puede_en(comercio_id, 'vender') and hecha_por = (select auth.uid())
              and exists (select 1 from public.tareas t where t.id = tarea_id and t.comercio_id = tareas_hechas.comercio_id));
create policy "hechas: destildar" on public.tareas_hechas for delete to authenticated using (public.puede_en(comercio_id, 'vender'));
revoke all on public.tareas_hechas from anon;
revoke update on public.tareas_hechas from authenticated;
