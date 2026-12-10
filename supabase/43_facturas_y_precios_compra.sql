-- Compras con los datos de la factura del proveedor, lista de precios de
-- compra y más datos de cada proveedor.
--
-- 1. Proveedores: razón social, CUIT, mail y dirección (todo opcional).
-- 2. Compras: tipo y número de comprobante, fecha, neto, IVA, otros impuestos,
--    descuento, total de la factura, forma de pago, cuándo vence y una nota.
--    Se cargan al registrar la compra y se pueden corregir después.
-- 3. precios_compra: lo que le pagás al proveedor por cada producto. Es una
--    tabla aparte (no una columna de productos) porque los productos los ve
--    cualquiera desde la web y el precio de compra es solo del comercio.
--    Al registrar una compra se actualiza solo con el costo que se cargó, y al
--    cargar la próxima compra el costo aparece puesto.

-- ---------------------------------------------------------------------
-- 1. Proveedores
-- ---------------------------------------------------------------------
alter table public.proveedores
  add column razon_social text check (length(razon_social) <= 120),
  add column cuit text check (length(cuit) <= 20),
  add column email text check (length(email) <= 120),
  add column direccion text check (length(direccion) <= 160);

-- ---------------------------------------------------------------------
-- 2. Datos de la factura en cada compra
-- ---------------------------------------------------------------------
alter table public.compras
  add column comprobante text check (comprobante in ('factura_a', 'factura_b', 'factura_c', 'remito', 'ticket', 'otro')),
  add column numero text check (length(numero) <= 40),
  add column fecha date,
  add column neto numeric(12, 2) check (neto >= 0),
  add column iva numeric(12, 2) check (iva >= 0),
  add column otros_impuestos numeric(12, 2) check (otros_impuestos >= 0),
  add column descuento numeric(12, 2) check (descuento >= 0),
  add column total_factura numeric(12, 2) check (total_factura >= 0),
  add column pago text check (pago in ('contado', 'cuenta_corriente', 'cheque', 'transferencia', 'otro')),
  add column vence_pago date,
  add column nota text check (length(nota) <= 500);

-- Pasa los datos de la factura (jsonb) a la fila de la compra. Lo usan
-- registrar_compra y guardar_factura_compra. Lo que no viene queda vacío.
create or replace function public.datos_factura(p jsonb)
returns table (comprobante text, numero text, fecha date, neto numeric, iva numeric, otros_impuestos numeric, descuento numeric, total_factura numeric, pago text, vence_pago date, nota text)
language plpgsql
stable
set search_path to ''
as $$
declare
  v_fecha date;
  v_vence date;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    p := '{}';
  end if;
  begin
    v_fecha := nullif(p ->> 'fecha', '')::date;
    v_vence := nullif(p ->> 'vence_pago', '')::date;
  exception when others then
    raise exception 'La fecha de la factura no es válida';
  end;
  if v_fecha is not null and (v_fecha < current_date - 3650 or v_fecha > current_date + 60) then
    raise exception 'La fecha de la factura no es válida';
  end if;
  if v_vence is not null and (v_vence < current_date - 3650 or v_vence > current_date + 3650) then
    raise exception 'La fecha de vencimiento del pago no es válida';
  end if;
  comprobante := nullif(p ->> 'comprobante', '');
  if comprobante is not null and comprobante not in ('factura_a', 'factura_b', 'factura_c', 'remito', 'ticket', 'otro') then
    raise exception 'Tipo de comprobante no válido';
  end if;
  pago := nullif(p ->> 'pago', '');
  if pago is not null and pago not in ('contado', 'cuenta_corriente', 'cheque', 'transferencia', 'otro') then
    raise exception 'Forma de pago no válida';
  end if;
  numero := nullif(left(trim(coalesce(p ->> 'numero', '')), 40), '');
  nota := nullif(left(trim(coalesce(p ->> 'nota', '')), 500), '');
  fecha := v_fecha;
  vence_pago := v_vence;
  begin
    neto := nullif(p ->> 'neto', '')::numeric;
    iva := nullif(p ->> 'iva', '')::numeric;
    otros_impuestos := nullif(p ->> 'otros_impuestos', '')::numeric;
    descuento := nullif(p ->> 'descuento', '')::numeric;
    total_factura := nullif(p ->> 'total_factura', '')::numeric;
  exception when others then
    raise exception 'Algún monto de la factura no es un número';
  end;
  if least(neto, iva, otros_impuestos, descuento, total_factura) < 0
     or greatest(neto, iva, otros_impuestos, descuento, total_factura) >= 1e10 then
    raise exception 'Algún monto de la factura no es válido';
  end if;
  return next;
end;
$$;
revoke execute on function public.datos_factura(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Precios de compra
-- ---------------------------------------------------------------------
create table public.precios_compra (
  producto_id bigint primary key references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  precio numeric(12, 2) not null check (precio >= 0 and precio < 1e10),
  actualizado_en timestamptz not null default now(),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null
);
create index on public.precios_compra (comercio_id);
create index on public.precios_compra (autor_id) where autor_id is not null;

alter table public.precios_compra enable row level security;
-- El producto tiene que ser del mismo comercio.
create policy "precios_compra: ver" on public.precios_compra for select to authenticated
  using (public.puede_en(comercio_id, 'productos'));
create policy "precios_compra: cargar" on public.precios_compra for insert to authenticated
  with check (
    public.puede_en(comercio_id, 'productos')
    and exists (select 1 from public.productos p where p.id = producto_id and p.comercio_id = precios_compra.comercio_id)
  );
create policy "precios_compra: cambiar" on public.precios_compra for update to authenticated
  using (public.puede_en(comercio_id, 'productos'))
  with check (
    public.puede_en(comercio_id, 'productos')
    and exists (select 1 from public.productos p where p.id = producto_id and p.comercio_id = precios_compra.comercio_id)
  );
create policy "precios_compra: borrar" on public.precios_compra for delete to authenticated
  using (public.puede_en(comercio_id, 'productos'));
revoke all on public.precios_compra from anon;

-- Los costos que ya se cargaron en compras pasan a ser el precio de compra.
insert into public.precios_compra (producto_id, comercio_id, precio, actualizado_en, autor_id)
select distinct on (ci.producto_id) ci.producto_id, c.comercio_id, ci.costo_unitario, c.creada_en, c.autor_id
from public.compra_items ci
join public.compras c on c.id = ci.compra_id
join public.productos p on p.id = ci.producto_id and p.comercio_id = c.comercio_id
where ci.producto_id is not null and ci.costo_unitario > 0
order by ci.producto_id, ci.id desc;

-- El costo de cada producto: el precio de compra; si no tiene, el último
-- costo cargado en una compra. Lo usan Compras y Estadísticas.
create or replace function public.ultimos_costos(p_comercio bigint)
returns table (producto_id bigint, costo_unitario numeric)
language sql
stable
security definer
set search_path to ''
as $$
  select pc.producto_id, pc.precio
  from public.precios_compra pc
  where pc.comercio_id = p_comercio and public.puede_leer(p_comercio, 'productos')
  union all
  select * from (
    select distinct on (ci.producto_id) ci.producto_id, ci.costo_unitario
    from public.compra_items ci
    join public.compras c on c.id = ci.compra_id
    where c.comercio_id = p_comercio and ci.producto_id is not null and public.puede_leer(p_comercio, 'productos')
      and not exists (select 1 from public.precios_compra pc where pc.producto_id = ci.producto_id)
    order by ci.producto_id, ci.id desc
  ) ultimos;
$$;

-- ---------------------------------------------------------------------
-- registrar_compra: ahora con los datos de la factura y actualizando el
-- precio de compra de cada producto.
-- ---------------------------------------------------------------------
drop function public.registrar_compra(bigint, bigint, text, jsonb);
create function public.registrar_compra(p_comercio bigint, p_proveedor bigint, p_remito text, p_items jsonb, p_factura jsonb default '{}')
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
  f record;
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
  select * into f from public.datos_factura(p_factura);
  insert into public.compras (comercio_id, proveedor_id, remito, autor_id, comprobante, numero, fecha, neto, iva, otros_impuestos, descuento, total_factura, pago, vence_pago, nota)
  values (p_comercio, p_proveedor, nullif(left(trim(coalesce(p_remito, '')), 40), ''), (select auth.uid()),
          f.comprobante, f.numero, f.fecha, f.neto, f.iva, f.otros_impuestos, f.descuento, f.total_factura, f.pago, f.vence_pago, f.nota)
  returning id into v_compra;

  perform set_config('vecired.motivo', 'compra', true);
  for it in select * from jsonb_array_elements(p_items) loop
    v_cant := (it ->> 'cantidad')::integer;
    v_costo := coalesce((it ->> 'costo')::numeric, 0);
    if v_cant is null or v_cant < 1 or v_cant > 99999 then
      raise exception 'Cantidad no válida';
    end if;
    if v_costo < 0 or v_costo >= 1e10 then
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
    -- El costo nuevo pasa a ser el precio de compra (si se cargó uno).
    if v_costo > 0 then
      insert into public.precios_compra (producto_id, comercio_id, precio, actualizado_en, autor_id)
      values (p.id, p_comercio, v_costo, now(), (select auth.uid()))
      on conflict (producto_id) do update set precio = excluded.precio, actualizado_en = excluded.actualizado_en, autor_id = excluded.autor_id;
    end if;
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
revoke execute on function public.registrar_compra(bigint, bigint, text, jsonb, jsonb) from public, anon;
grant execute on function public.registrar_compra(bigint, bigint, text, jsonb, jsonb) to authenticated;

-- Corregir o completar los datos de la factura de una compra ya cargada (no
-- cambia los productos ni el stock).
create or replace function public.guardar_factura_compra(p_compra bigint, p_remito text, p_factura jsonb)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_comercio bigint;
  f record;
begin
  select comercio_id into v_comercio from public.compras where id = p_compra;
  if v_comercio is null or not public.puede_en(v_comercio, 'productos') then
    raise exception 'No tenés permiso para cambiar esta compra';
  end if;
  select * into f from public.datos_factura(p_factura);
  update public.compras
  set remito = nullif(left(trim(coalesce(p_remito, '')), 40), ''),
      comprobante = f.comprobante, numero = f.numero, fecha = f.fecha, neto = f.neto, iva = f.iva,
      otros_impuestos = f.otros_impuestos, descuento = f.descuento, total_factura = f.total_factura,
      pago = f.pago, vence_pago = f.vence_pago, nota = f.nota
  where id = p_compra;
end;
$$;
revoke execute on function public.guardar_factura_compra(bigint, text, jsonb) from public, anon;
grant execute on function public.guardar_factura_compra(bigint, text, jsonb) to authenticated;
