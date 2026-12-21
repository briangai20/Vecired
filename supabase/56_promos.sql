-- Promos del mostrador (2026-12-21): 2x1, 2da al %, % de descuento en un
-- producto, combos ("hilo + agujas a $1.500") y descuentos generales por medio
-- de pago, día de la semana o desde cierto monto.
--
-- La base calcula sola las promos al registrar la venta (public.aplicar_promos,
-- la misma cuenta que web/src/lib/panel/promos-mostrador.ts), así nadie puede
-- inventar un descuento: los precios que llegan son los de siempre (o los de
-- la lista) y la rebaja la pone la base. Cada renglón queda guardado con su
-- precio final por unidad (con 4 decimales, para que la cuenta cierre), lo que
-- se le descontó y el nombre de la promo; la venta, con el total de descuento
-- y el detalle de cada promo. Devoluciones, caja, ganancia y planillas siguen
-- usando el precio final, sin cambios.

create table public.promos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  tipo text not null check (tipo in ('cantidad', 'combo', 'descuento')),
  producto_id bigint references public.productos (id) on delete cascade,
  modo text check (modo in ('nxm', 'segunda', 'porcentaje')),
  lleva integer check (lleva between 2 and 99),
  paga integer check (paga between 1 and 98),
  porcentaje integer check (porcentaje between 1 and 100),
  precio numeric(12, 2) check (precio >= 0),
  medios text[] not null default '{}' check (medios <@ array['efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'fiado']),
  dias smallint[] not null default '{}' check (dias <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]),
  minimo numeric(12, 2) not null default 0 check (minimo >= 0),
  hasta date,
  activa boolean not null default true,
  creada_en timestamptz not null default now(),
  constraint promo_completa check (
    (tipo = 'cantidad' and producto_id is not null and (
       (modo = 'nxm' and lleva is not null and paga is not null and paga < lleva)
       or (modo = 'segunda' and porcentaje is not null)
       or (modo = 'porcentaje' and porcentaje <= 90)))
    or (tipo = 'combo' and precio is not null)
    or (tipo = 'descuento' and porcentaje is not null and porcentaje <= 90)
  )
);
create index on public.promos (comercio_id);
create index on public.promos (producto_id);
create unique index promos_nombre on public.promos (comercio_id, lower(trim(nombre)));

-- Qué lleva cada combo.
create table public.promo_items (
  promo_id bigint not null references public.promos (id) on delete cascade,
  producto_id bigint not null references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  cantidad integer not null default 1 check (cantidad between 1 and 99),
  primary key (promo_id, producto_id)
);
create index on public.promo_items (producto_id);
create index on public.promo_items (comercio_id);

-- El producto tiene que ser del mismo comercio que la promo.
create function public.controlar_promo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.producto_id is not null and not exists (select 1 from public.productos where id = new.producto_id and comercio_id = new.comercio_id) then
    raise exception 'El producto no es de este comercio';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlar_promo() from public, anon, authenticated;
create trigger controlar_promo before insert or update on public.promos
  for each row execute function public.controlar_promo();

create function public.controlar_item_promo()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.promos pr join public.productos p on p.comercio_id = pr.comercio_id
                 where pr.id = new.promo_id and pr.tipo = 'combo' and p.id = new.producto_id and pr.comercio_id = new.comercio_id) then
    raise exception 'El producto no es de este comercio';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.promo_items where promo_id = new.promo_id) >= 10 then
    raise exception 'Un combo lleva hasta 10 productos distintos';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlar_item_promo() from public, anon, authenticated;
create trigger controlar_item_promo before insert or update on public.promo_items
  for each row execute function public.controlar_item_promo();

-- Ver: los que venden (para cobrar con las promos). Armar y cambiar: los que manejan productos.
alter table public.promos enable row level security;
alter table public.promo_items enable row level security;
create policy "promos: ver" on public.promos for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "promos: cargar" on public.promos for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "promos: cambiar" on public.promos for update to authenticated
  using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "promos: borrar" on public.promos for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "promo items: ver" on public.promo_items for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "promo items: cargar" on public.promo_items for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
create policy "promo items: cambiar" on public.promo_items for update to authenticated
  using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
create policy "promo items: borrar" on public.promo_items for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.promos, public.promo_items from anon, authenticated;
grant select, delete on public.promos to authenticated;
grant insert (comercio_id, nombre, tipo, producto_id, modo, lleva, paga, porcentaje, precio, medios, dias, minimo, hasta, activa) on public.promos to authenticated;
grant update (nombre, producto_id, modo, lleva, paga, porcentaje, precio, medios, dias, minimo, hasta, activa) on public.promos to authenticated;
grant select, insert, update (cantidad), delete on public.promo_items to authenticated;

-- Lo que queda guardado en cada venta.
alter table public.venta_items
  alter column precio_unitario type numeric(14, 4),
  add column descuento numeric(12, 2) not null default 0,
  add column promo text;
alter table public.devolucion_items alter column precio_unitario type numeric(14, 4);
alter table public.ventas
  add column descuento numeric(12, 2) not null default 0,
  add column promos jsonb not null default '[]';

-- Aplica las promos vigentes a los renglones de una venta recién cargada
-- (precio_unitario todavía sin promo) y devuelve el descuento total. La misma
-- cuenta que lib/panel/promos-mostrador.ts, en centavos y para abajo.
create function public.aplicar_promos(p_venta bigint, p_comercio bigint, p_medio text)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ahora timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  v_hoy date := v_ahora::date;
  v_dia smallint := extract(dow from v_ahora)::smallint;
  ids bigint[];
  prods bigint[];
  cants integer[];
  precs numeric[];
  descs numeric[];
  etis text[];
  libres integer[];
  netos numeric[];
  n integer;
  i integer;
  k integer;
  pr record;
  c record;
  v_mejor numeric;
  v_cual text;
  v numeric;
  v_idx integer[];
  v_cants integer[];
  v_pesos numeric[];
  v_valor numeric;
  v_veces integer;
  v_suma numeric;
  v_usado numeric;
  v_ultimo integer;
  v_parte numeric;
  v_sub numeric;
  v_total numeric;
  v_nombres text[] := '{}';
  v_montos numeric[] := '{}';
  v_pos integer;
  v_combos jsonb := '[]';
begin
  select array_agg(vi.id order by vi.id), array_agg(vi.producto_id order by vi.id), array_agg(vi.cantidad order by vi.id),
         array_agg(round(vi.precio_unitario * 100) order by vi.id)
    into ids, prods, cants, precs
    from public.venta_items vi where vi.venta_id = p_venta;
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 or not exists (select 1 from public.promos where comercio_id = p_comercio and activa) then
    return 0;
  end if;
  descs := array_fill(0::numeric, array[n]);
  etis := array_fill(null::text, array[n]);

  -- 1. Por cantidad: la que más conviene en cada renglón.
  for i in 1..n loop
    continue when prods[i] is null or cants[i] < 1 or precs[i] <= 0;
    v_mejor := 0;
    v_cual := null;
    for pr in
      select * from public.promos
      where comercio_id = p_comercio and activa and tipo = 'cantidad' and producto_id = prods[i]
        and (cardinality(dias) = 0 or v_dia = any (dias)) and (hasta is null or hasta >= v_hoy)
      order by id
    loop
      v := case
        when pr.modo = 'nxm' then floor(cants[i] / pr.lleva) * (pr.lleva - pr.paga) * precs[i]
        when pr.modo = 'segunda' then floor(floor(cants[i] / 2) * precs[i] * pr.porcentaje / 100.0)
        when pr.modo = 'porcentaje' then floor(cants[i] * precs[i] * pr.porcentaje / 100.0)
        else 0 end;
      if v > v_mejor then
        v_mejor := v;
        v_cual := pr.nombre;
      end if;
    end loop;
    if v_cual is not null then
      descs[i] := v_mejor;
      etis[i] := v_cual;
      v_pos := array_position(v_nombres, v_cual);
      if v_pos is null then
        v_nombres := v_nombres || v_cual;
        v_montos := v_montos || v_mejor;
      else
        v_montos[v_pos] := v_montos[v_pos] + v_mejor;
      end if;
    end if;
  end loop;

  -- 2. Combos, con los renglones que no tuvieron promo por cantidad.
  libres := array_fill(0, array[n]);
  for i in 1..n loop
    if prods[i] is not null and descs[i] = 0 and precs[i] > 0 and cants[i] > 0 then
      libres[i] := cants[i];
    end if;
  end loop;
  for pr in
    select * from public.promos x
    where x.comercio_id = p_comercio and x.activa and x.tipo = 'combo'
      and (cardinality(x.dias) = 0 or v_dia = any (x.dias)) and (x.hasta is null or x.hasta >= v_hoy)
      and exists (select 1 from public.promo_items it where it.promo_id = x.id)
    order by x.id
  loop
    v_idx := '{}';
    v_cants := '{}';
    v_valor := 0;
    for c in select it.producto_id, it.cantidad from public.promo_items it where it.promo_id = pr.id order by it.producto_id loop
      k := null;
      for i in 1..n loop
        if prods[i] = c.producto_id and libres[i] > 0 then
          k := i;
          exit;
        end if;
      end loop;
      if k is null then
        v_idx := null;
        exit;
      end if;
      v_idx := v_idx || k;
      v_cants := v_cants || c.cantidad;
      v_valor := v_valor + c.cantidad * precs[k];
    end loop;
    if v_idx is not null and v_valor - round(pr.precio * 100) > 0 then
      v_combos := v_combos || jsonb_build_object('id', pr.id, 'nombre', pr.nombre, 'ahorro', v_valor - round(pr.precio * 100), 'idx', to_jsonb(v_idx), 'cants', to_jsonb(v_cants));
    end if;
  end loop;
  for c in
    select (e ->> 'id')::bigint id, e ->> 'nombre' nombre, (e ->> 'ahorro')::numeric ahorro,
           array(select x::integer from jsonb_array_elements_text(e -> 'idx') with ordinality t(x, o) order by o) idx,
           array(select x::integer from jsonb_array_elements_text(e -> 'cants') with ordinality t(x, o) order by o) cants
    from jsonb_array_elements(v_combos) e
    order by 3 desc, 1
  loop
    v_veces := null;
    for k in 1..array_length(c.idx, 1) loop
      v_veces := least(coalesce(v_veces, 2147483647), floor(libres[c.idx[k]] / c.cants[k])::integer);
    end loop;
    continue when coalesce(v_veces, 0) < 1;
    -- Repartir el ahorro de un combo entre sus productos, en proporción a lo que valen.
    v_suma := 0;
    for k in 1..array_length(c.idx, 1) loop
      v_suma := v_suma + c.cants[k] * precs[c.idx[k]];
    end loop;
    v_usado := 0;
    v_ultimo := array_length(c.idx, 1);
    for k in 1..v_ultimo loop
      if k = v_ultimo then
        v_parte := c.ahorro - v_usado;
      else
        v_parte := floor(c.ahorro * c.cants[k] * precs[c.idx[k]] / v_suma);
        v_usado := v_usado + v_parte;
      end if;
      i := c.idx[k];
      libres[i] := libres[i] - c.cants[k] * v_veces;
      descs[i] := descs[i] + v_parte * v_veces;
      if etis[i] is null then
        etis[i] := c.nombre;
      elsif position(c.nombre in etis[i]) = 0 then
        etis[i] := etis[i] || ' · ' || c.nombre;
      end if;
    end loop;
    v_pos := array_position(v_nombres, c.nombre);
    if v_pos is null then
      v_nombres := v_nombres || c.nombre;
      v_montos := v_montos || c.ahorro * v_veces;
    else
      v_montos[v_pos] := v_montos[v_pos] + c.ahorro * v_veces;
    end if;
  end loop;

  -- 3. Descuento general: el de mayor porcentaje que se cumpla.
  netos := array_fill(0::numeric, array[n]);
  v_sub := 0;
  for i in 1..n loop
    netos[i] := greatest(0, cants[i] * precs[i] - descs[i]);
    v_sub := v_sub + netos[i];
  end loop;
  select * into pr from public.promos
  where comercio_id = p_comercio and activa and tipo = 'descuento'
    and (cardinality(dias) = 0 or v_dia = any (dias)) and (hasta is null or hasta >= v_hoy)
    and (cardinality(medios) = 0 or p_medio = any (medios))
    and v_sub >= round(minimo * 100)
  order by porcentaje desc, id
  limit 1;
  if found and v_sub > 0 then
    v_total := floor(v_sub * pr.porcentaje / 100.0);
    if v_total > 0 then
      v_ultimo := 0;
      for i in 1..n loop
        if netos[i] > 0 then
          v_ultimo := i;
        end if;
      end loop;
      v_usado := 0;
      for i in 1..n loop
        continue when netos[i] <= 0;
        if i = v_ultimo then
          v_parte := v_total - v_usado;
        else
          v_parte := floor(v_total * netos[i] / v_sub);
          v_usado := v_usado + v_parte;
        end if;
        continue when v_parte = 0;
        descs[i] := descs[i] + v_parte;
        etis[i] := case when etis[i] is null then pr.nombre else etis[i] || ' · ' || pr.nombre end;
      end loop;
      v_nombres := v_nombres || pr.nombre;
      v_montos := v_montos || v_total;
    end if;
  end if;

  -- Guardar: precio final por unidad, descuento y nombre de la promo.
  v_total := 0;
  for i in 1..n loop
    continue when descs[i] = 0;
    update public.venta_items
      set precio_unitario = round((cants[i] * precs[i] - descs[i]) / cants[i] / 100.0, 4),
          descuento = descs[i] / 100.0,
          promo = left(etis[i], 200)
      where id = ids[i];
    v_total := v_total + descs[i];
  end loop;
  if v_total > 0 then
    update public.ventas
      set descuento = v_total / 100.0,
          promos = (select coalesce(jsonb_agg(jsonb_build_object('nombre', v_nombres[g.pos], 'descuento', v_montos[g.pos] / 100.0) order by g.pos), '[]')
                    from generate_subscripts(v_nombres, 1) g(pos))
      where id = p_venta;
  end if;
  return v_total / 100.0;
end;
$$;
revoke execute on function public.aplicar_promos(bigint, bigint, text) from public, anon, authenticated;

-- registrar_venta: carga los renglones con su precio de siempre (o de la lista),
-- controla el precio cambiado sobre ese precio y después aplica las promos.
create or replace function public.registrar_venta(p_comercio bigint, p_items jsonb, p_medio text, p_cliente bigint default null, p_absorbido numeric default 0, p_lista bigint default null)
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
  v_desc numeric;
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
  v_desc := public.aplicar_promos(v_venta, p_comercio, p_medio);
  v_total := round(v_total, 2) - v_desc;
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
