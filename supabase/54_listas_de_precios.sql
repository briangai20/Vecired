-- Listas de precios (2026-12-21): minorista, mayorista, precio especial para
-- algunos clientes.
--
-- Cada lista tiene un ajuste sobre el precio normal (ej. −15 %) con su
-- redondeo, y si hace falta un precio fijo para algunos productos. Un cliente
-- puede tener su lista: en el mostrador, al elegirlo, se cobra con esa lista.
-- Vender con el precio de la lista elegida no pide el código de "precio
-- cambiado"; cualquier otro precio, como siempre, sí.

create table public.listas_precios (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 40),
  ajuste numeric(5, 2) not null default 0 check (ajuste between -90 and 300),
  redondeo integer not null default 0 check (redondeo in (0, 1, 10, 50, 100)),
  creada_en timestamptz not null default now()
);
create index on public.listas_precios (comercio_id);
create unique index listas_precios_nombre on public.listas_precios (comercio_id, lower(trim(nombre)));

create table public.lista_precios_items (
  lista_id bigint not null references public.listas_precios (id) on delete cascade,
  producto_id bigint not null references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  precio numeric(12, 2) not null check (precio >= 0),
  actualizado_en timestamptz not null default now(),
  primary key (lista_id, producto_id)
);
create index on public.lista_precios_items (producto_id);
create index on public.lista_precios_items (comercio_id);

-- El producto y la lista tienen que ser del mismo comercio.
create function public.controlar_item_lista()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.listas_precios l join public.productos p on p.comercio_id = l.comercio_id
                 where l.id = new.lista_id and p.id = new.producto_id and l.comercio_id = new.comercio_id) then
    raise exception 'El producto no es de este comercio';
  end if;
  new.actualizado_en := now();
  return new;
end;
$$;
revoke execute on function public.controlar_item_lista() from public, anon, authenticated;
create trigger controlar_item_lista before insert or update on public.lista_precios_items
  for each row execute function public.controlar_item_lista();

-- Ver: los que venden (para cobrar con la lista). Armar y cambiar: los que manejan productos.
alter table public.listas_precios enable row level security;
alter table public.lista_precios_items enable row level security;
create policy "listas: ver" on public.listas_precios for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "listas: cargar" on public.listas_precios for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "listas: cambiar" on public.listas_precios for update to authenticated
  using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "listas: borrar" on public.listas_precios for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "listas items: ver" on public.lista_precios_items for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "listas items: cargar" on public.lista_precios_items for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "listas items: cambiar" on public.lista_precios_items for update to authenticated
  using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "listas items: borrar" on public.lista_precios_items for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.listas_precios, public.lista_precios_items from anon, authenticated;
grant select, insert (comercio_id, nombre, ajuste, redondeo), update (nombre, ajuste, redondeo), delete on public.listas_precios to authenticated;
grant select, insert, update (precio), delete on public.lista_precios_items to authenticated;

-- La lista de cada cliente (la cambia quien maneja productos, no cualquier vendedor).
alter table public.clientes add column lista_id bigint references public.listas_precios (id) on delete set null;
create index on public.clientes (lista_id);

create function public.controlar_lista_cliente()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.lista_id is not distinct from (case when tg_op = 'UPDATE' then old.lista_id end) then
    return new;
  end if;
  if new.lista_id is not null and not exists (select 1 from public.listas_precios where id = new.lista_id and comercio_id = new.comercio_id) then
    raise exception 'La lista no es de este comercio';
  end if;
  if (select auth.uid()) is not null and not public.puede_en(new.comercio_id, 'productos') then
    raise exception 'Solo quien maneja los productos puede cambiar la lista de precios de un cliente';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlar_lista_cliente() from public, anon, authenticated;
create trigger controlar_lista_cliente before insert or update of lista_id on public.clientes
  for each row execute function public.controlar_lista_cliente();

-- Con qué lista se cobró cada venta.
alter table public.ventas add column lista_id bigint references public.listas_precios (id) on delete set null;
create index on public.ventas (lista_id);

-- El precio de un producto en una lista (la misma cuenta que lib/panel/listas.ts).
create function public.precio_en_lista(p_lista bigint, p_producto bigint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select i.precio from public.lista_precios_items i where i.lista_id = l.id and i.producto_id = p.id),
    case
      when p.precio is null then null
      when l.redondeo > 0 then greatest(0, round(round(p.precio * (100 + l.ajuste)) / (l.redondeo * 100)) * l.redondeo)
      else greatest(0, round(p.precio * (100 + l.ajuste)) / 100)
    end)
  from public.listas_precios l join public.productos p on p.comercio_id = l.comercio_id
  where l.id = p_lista and p.id = p_producto;
$$;
revoke execute on function public.precio_en_lista(bigint, bigint) from public, anon, authenticated;

-- registrar_venta, ahora con la lista con la que se cobra.
drop function public.registrar_venta(bigint, jsonb, text, bigint, numeric);
create function public.registrar_venta(p_comercio bigint, p_items jsonb, p_medio text, p_cliente bigint default null, p_absorbido numeric default 0, p_lista bigint default null)
returns table (venta_id bigint, numero integer, total numeric, faltantes integer)
language plpgsql
security definer
set search_path = ''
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
  v_de_lista numeric;
  v_nombre text;
  v_baja integer;
  v_cambios text[] := '{}';
  v_absorbido numeric := round(coalesce(p_absorbido, 0), 2);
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
  if p_lista is not null and not exists (select 1 from public.listas_precios where id = p_lista and comercio_id = p_comercio) then
    raise exception 'La lista de precios no es de este comercio';
  end if;
  if v_absorbido < 0 then
    raise exception 'Lo absorbido no puede ser negativo';
  end if;
  if v_absorbido > 0 and p_medio = 'fiado' then
    raise exception 'En una venta fiada no se absorbe nada';
  end if;

  perform 1 from public.comercios where id = p_comercio for update;
  select coalesce(max(v.numero), 0) + 1 into v_numero from public.ventas v where v.comercio_id = p_comercio;
  insert into public.ventas (comercio_id, numero, total, medio_pago, autor_id, cliente_id, lista_id)
  values (p_comercio, v_numero, 0, p_medio, (select auth.uid()), p_cliente, p_lista)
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
      v_de_lista := case when p_lista is not null then public.precio_en_lista(p_lista, p.id) end;
      v_precio := coalesce((it ->> 'precio')::numeric, v_de_lista, p.precio, 0);
      if p.precio is not null and v_precio <> p.precio and v_precio <> coalesce(public.precio_vigente(p.id), p.precio)
         and (v_de_lista is null or abs(v_precio - v_de_lista) >= 0.01) then
        v_cambios := v_cambios || format('%s de $%s a $%s', p.nombre, coalesce(v_de_lista, p.precio), v_precio);
      end if;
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
  if v_absorbido > round(v_total, 2) then
    raise exception 'Lo absorbido no puede ser más que el total';
  end if;
  if cardinality(v_cambios) > 0 then
    perform public.exigir_codigo(p_comercio, 'precio_venta',
      format('Venta N.º %s con precio cambiado: %s', lpad(v_numero::text, 5, '0'), array_to_string(v_cambios, '; ')));
  end if;
  if v_absorbido > 0 then
    perform public.exigir_codigo(p_comercio, 'absorbido',
      format('Venta N.º %s: el comercio absorbió $%s (no tenía cambio)', lpad(v_numero::text, 5, '0'), v_absorbido));
  end if;
  update public.ventas set total = round(v_total, 2), absorbido = v_absorbido where id = v_venta;
  if p_medio = 'fiado' then
    insert into public.cuenta_movimientos (comercio_id, cliente_id, tipo, monto, venta_id, nota, autor_id)
    values (p_comercio, p_cliente, 'fiado', round(v_total, 2), v_venta, 'Venta N.º ' || lpad(v_numero::text, 5, '0'), (select auth.uid()));
  end if;
  return query select v_venta, v_numero, round(v_total, 2), v_faltan;
end;
$$;
revoke execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint) to authenticated;
