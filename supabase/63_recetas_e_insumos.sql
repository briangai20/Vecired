-- Recetas e insumos (2026-12-23), función opcional "recetas" de Mi gestión.
--
-- Un producto puede tener una receta: qué ingredientes lleva (otros productos
-- del comercio) y cuánto rinde. Dos formas:
--   'venta': se arma al vender (un sándwich). No tiene stock propio: al cobrarlo
--            en el mostrador, o al retirar una reserva, bajan sus ingredientes.
--   'tanda': se elabora antes (pan, pastas). Al anotar la tanda bajan los
--            ingredientes y sube el stock de lo elaborado.
-- Si falta un ingrediente la venta no se frena: baja lo que haya. Anular la
-- venta o deshacer la tanda devuelve lo que había bajado; una devolución no,
-- porque los ingredientes ya se usaron. El costo del producto sale de la receta.

create table public.recetas (
  producto_id bigint primary key references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  forma text not null check (forma in ('venta', 'tanda')),
  rinde numeric(12, 3) not null default 1 check (rinde > 0 and rinde <= 99999),
  actualizada_en timestamptz not null default now()
);
create index on public.recetas (comercio_id);

create table public.receta_items (
  producto_id bigint not null references public.recetas (producto_id) on delete cascade,
  insumo_id bigint not null references public.productos (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  cantidad numeric(12, 3) not null check (cantidad > 0 and cantidad <= 99999),
  primary key (producto_id, insumo_id),
  check (producto_id <> insumo_id)
);
create index on public.receta_items (insumo_id);
create index on public.receta_items (comercio_id);

create table public.elaboraciones (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  producto_id bigint references public.productos (id) on delete set null,
  producto_nombre text not null,
  cantidad numeric(12, 3) not null check (cantidad > 0),
  unidad text not null default 'unidad',
  costo numeric(14, 2),
  autor_id uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now(),
  anulada_en timestamptz
);
create index on public.elaboraciones (comercio_id, creada_en desc);
create index on public.elaboraciones (producto_id);
create index on public.elaboraciones (autor_id);

-- Lo que se usó de cada ingrediente. cantidad: lo que pedía la receta;
-- baja: lo que de verdad bajó del stock (menos, si no alcanzaba).
create table public.insumos_usados (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  insumo_id bigint not null references public.productos (id) on delete cascade,
  cantidad numeric(14, 3) not null,
  baja numeric(14, 3) not null,
  costo_unitario numeric(14, 4),
  venta_item_id bigint references public.venta_items (id) on delete cascade,
  reserva_id bigint references public.reservas (id) on delete cascade,
  elaboracion_id bigint references public.elaboraciones (id) on delete cascade,
  creada_en timestamptz not null default now(),
  check (num_nonnulls(venta_item_id, reserva_id, elaboracion_id) = 1)
);
create index on public.insumos_usados (comercio_id, creada_en);
create index on public.insumos_usados (insumo_id);
create index on public.insumos_usados (venta_item_id);
create index on public.insumos_usados (reserva_id);
create index on public.insumos_usados (elaboracion_id);

-- Se leen desde el panel; se escriben solo con las funciones de abajo.
alter table public.recetas enable row level security;
alter table public.receta_items enable row level security;
alter table public.elaboraciones enable row level security;
alter table public.insumos_usados enable row level security;
create policy "recetas: ver" on public.recetas for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "receta items: ver" on public.receta_items for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "elaboraciones: ver" on public.elaboraciones for select to authenticated using (public.puede_en(comercio_id, 'productos'));
create policy "insumos usados: ver" on public.insumos_usados for select to authenticated using (public.puede_en(comercio_id, 'productos'));
revoke all on public.recetas, public.receta_items, public.elaboraciones, public.insumos_usados from anon, authenticated;
grant select on public.recetas, public.receta_items, public.elaboraciones, public.insumos_usados to authenticated;

alter table public.stock_movimientos drop constraint stock_movimientos_motivo_check;
alter table public.stock_movimientos add constraint stock_movimientos_motivo_check
  check (motivo in ('venta', 'venta_anulada', 'reserva', 'devolucion', 'ajuste', 'inicial', 'compra', 'vencido', 'conteo', 'perdida', 'pase', 'receta', 'elaboracion'));

-- Cuánto cuesta un producto: lo que suma su receta (si todos los ingredientes
-- tienen costo) o, si no, el último precio de compra.
create function public.costo_de(p_producto bigint, p_nivel integer default 0)
returns numeric
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v numeric;
begin
  if p_nivel > 5 then
    return null;
  end if;
  select case when count(*) = count(c.costo) then round(sum(i.cantidad * c.costo) / r.rinde, 4) end into v
  from public.recetas r
  join public.receta_items i on i.producto_id = r.producto_id
  cross join lateral (select public.costo_de(i.insumo_id, p_nivel + 1) as costo) c
  where r.producto_id = p_producto and public.usa_funcion(r.comercio_id, 'recetas')
  group by r.rinde;
  if v is not null then
    return v;
  end if;
  return coalesce(
    (select pc.precio from public.precios_compra pc where pc.producto_id = p_producto),
    (select ci.costo_unitario from public.compra_items ci where ci.producto_id = p_producto order by ci.id desc limit 1)
  );
end;
$$;
revoke execute on function public.costo_de(bigint, integer) from public, anon, authenticated;

create or replace function public.ultimos_costos(p_comercio bigint)
returns table (producto_id bigint, costo_unitario numeric)
language sql
stable
security definer
set search_path = ''
as $$
  with de_receta as materialized (
    select r.producto_id, round(public.costo_de(r.producto_id), 2) costo
    from public.recetas r
    where r.comercio_id = p_comercio and public.puede_leer(p_comercio, 'productos')
  )
  select d.producto_id, d.costo from de_receta d where d.costo is not null
  union all
  select pc.producto_id, pc.precio
  from public.precios_compra pc
  where pc.comercio_id = p_comercio and public.puede_leer(p_comercio, 'productos')
    and not exists (select 1 from de_receta d where d.producto_id = pc.producto_id)
  union all
  select * from (
    select distinct on (ci.producto_id) ci.producto_id, ci.costo_unitario
    from public.compra_items ci
    join public.compras c on c.id = ci.compra_id
    where c.comercio_id = p_comercio and ci.producto_id is not null and public.puede_leer(p_comercio, 'productos')
      and not exists (select 1 from public.precios_compra pc where pc.producto_id = ci.producto_id)
      and not exists (select 1 from de_receta d where d.producto_id = ci.producto_id)
    order by ci.producto_id, ci.id desc
  ) ultimos;
$$;

-- Baja los ingredientes de una cantidad de producto y anota cuánto se usó.
-- Lo que va por unidad se redondea para arriba (no se usa medio huevo).
create function public.usar_insumos(p_producto bigint, p_cantidad numeric, p_motivo text, p_venta_item bigint, p_reserva bigint, p_elaboracion bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  i record;
  v_n numeric;
  v_baja numeric;
  v_antes text := coalesce(current_setting('vecired.motivo', true), '');
begin
  perform set_config('vecired.motivo', p_motivo, true);
  for i in
    select p.id, p.comercio_id, p.unidad, p.modo, p.stock, ri.cantidad, r.rinde
    from public.recetas r
    join public.receta_items ri on ri.producto_id = r.producto_id
    join public.productos p on p.id = ri.insumo_id
    where r.producto_id = p_producto
    order by p.id
    for update of p
  loop
    v_n := round(i.cantidad * p_cantidad / i.rinde, 3);
    if i.unidad = 'unidad' then
      v_n := ceil(v_n);
    end if;
    continue when v_n <= 0;
    v_baja := case when i.modo = 'exacto' then least(coalesce(i.stock, 0), v_n) else 0 end;
    if v_baja > 0 then
      update public.productos set stock = stock - v_baja where id = i.id;
    end if;
    insert into public.insumos_usados (comercio_id, insumo_id, cantidad, baja, costo_unitario, venta_item_id, reserva_id, elaboracion_id)
    values (i.comercio_id, i.id, v_n, v_baja, public.costo_de(i.id), p_venta_item, p_reserva, p_elaboracion);
  end loop;
  perform set_config('vecired.motivo', v_antes, true);
end;
$$;
revoke execute on function public.usar_insumos(bigint, numeric, text, bigint, bigint, bigint) from public, anon, authenticated;

-- Devuelve lo que había bajado (venta anulada, reserva corregida o tanda deshecha).
create function public.devolver_insumos(p_motivo text, p_venta bigint, p_reserva bigint, p_elaboracion bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  u record;
  v_antes text := coalesce(current_setting('vecired.motivo', true), '');
  v_venta text := coalesce(current_setting('vecired.venta', true), '');
begin
  perform set_config('vecired.motivo', p_motivo, true);
  perform set_config('vecired.venta', coalesce(p_venta::text, ''), true);
  for u in
    delete from public.insumos_usados x
    where x.elaboracion_id = p_elaboracion or x.reserva_id = p_reserva
       or x.venta_item_id in (select vi.id from public.venta_items vi where vi.venta_id = p_venta)
    returning x.insumo_id, x.baja
  loop
    if u.baja > 0 then
      update public.productos
      set stock = coalesce(stock, 0) + case when unidad = 'unidad' then trunc(u.baja) else u.baja end
      where id = u.insumo_id and modo = 'exacto';
    end if;
  end loop;
  perform set_config('vecired.motivo', v_antes, true);
  perform set_config('vecired.venta', v_venta, true);
end;
$$;
revoke execute on function public.devolver_insumos(text, bigint, bigint, bigint) from public, anon, authenticated;

-- ¿Este producto se arma al vender? (con la función prendida y sin stock propio)
create function public.se_arma_al_vender(p_producto bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.recetas r join public.productos p on p.id = r.producto_id
    where r.producto_id = p_producto and r.forma = 'venta' and p.modo <> 'exacto' and public.usa_funcion(r.comercio_id, 'recetas'));
$$;
revoke execute on function public.se_arma_al_vender(bigint) from public, anon, authenticated;

create function public.insumos_de_venta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.producto_id is not null and public.se_arma_al_vender(new.producto_id) then
    perform public.usar_insumos(new.producto_id, new.cantidad, 'receta', new.id, null, null);
  end if;
  return new;
end;
$$;
revoke execute on function public.insumos_de_venta() from public, anon, authenticated;
create trigger insumos_de_venta after insert on public.venta_items
  for each row execute function public.insumos_de_venta();

create function public.insumos_de_venta_anulada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.devolver_insumos('venta_anulada', new.id, null, null);
  return new;
end;
$$;
revoke execute on function public.insumos_de_venta_anulada() from public, anon, authenticated;
create trigger insumos_de_venta_anulada after update of anulada_en on public.ventas
  for each row when (new.anulada_en is not null and old.anulada_en is null)
  execute function public.insumos_de_venta_anulada();

create function public.insumos_de_reserva()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.estado = 'retirada' then
    if new.producto_id is not null and public.se_arma_al_vender(new.producto_id) then
      perform public.usar_insumos(new.producto_id, new.cantidad, 'receta', null, new.id, null);
    end if;
  else
    perform public.devolver_insumos('devolucion', null, new.id, null);
  end if;
  return new;
end;
$$;
revoke execute on function public.insumos_de_reserva() from public, anon, authenticated;
create trigger insumos_de_reserva after update of estado on public.reservas
  for each row when (new.estado is distinct from old.estado and (new.estado = 'retirada' or old.estado = 'retirada'))
  execute function public.insumos_de_reserva();

-- Guardar la receta entera (reemplaza la anterior).
create function public.guardar_receta(p_producto bigint, p_forma text, p_rinde numeric, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.productos;
  x public.productos;
  it jsonb;
  v_cant numeric;
  v_rinde numeric;
begin
  select * into p from public.productos where id = p_producto for update;
  if not found or not public.puede_en(p.comercio_id, 'productos') then
    raise exception 'Producto no encontrado';
  end if;
  if p_forma is null or p_forma not in ('venta', 'tanda') then
    raise exception 'Elegí si se arma al vender o se elabora antes';
  end if;
  v_rinde := public.cantidad_de(p.unidad, p_rinde::text);
  if v_rinde is null or v_rinde <= 0 or v_rinde > 99999 then
    raise exception 'Decí cuánto sale con esta receta';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 40 then
    raise exception 'La receta lleva entre 1 y 40 ingredientes';
  end if;
  if p_forma = 'venta' and exists (select 1 from public.receta_items ri where ri.insumo_id = p.id) then
    raise exception '% es ingrediente de otra receta: tiene que elaborarse antes, no al vender', p.nombre;
  end if;

  insert into public.recetas (producto_id, comercio_id, forma, rinde)
  values (p.id, p.comercio_id, p_forma, v_rinde)
  on conflict (producto_id) do update set forma = excluded.forma, rinde = excluded.rinde, actualizada_en = now();
  delete from public.receta_items where producto_id = p.id;

  for it in select * from jsonb_array_elements(p_items) loop
    select * into x from public.productos where id = (it ->> 'insumo')::bigint and comercio_id = p.comercio_id;
    if not found then
      raise exception 'Un ingrediente no es de este comercio';
    end if;
    if x.id = p.id then
      raise exception 'Un producto no puede ser ingrediente de sí mismo';
    end if;
    if exists (select 1 from public.recetas r where r.producto_id = x.id and r.forma = 'venta') then
      raise exception '% se arma al vender: no puede ser ingrediente', x.nombre;
    end if;
    v_cant := public.cantidad_de(x.unidad, it ->> 'cantidad');
    if v_cant is null or v_cant <= 0 or v_cant > 99999 then
      raise exception 'Decí cuánto lleva de %', x.nombre;
    end if;
    -- Al vender de a uno no se puede bajar medio pan.
    if p_forma = 'venta' and p.unidad = 'unidad' and x.unidad = 'unidad' and v_cant / v_rinde <> trunc(v_cant / v_rinde) then
      raise exception '% va por unidad y no se puede repartir justo en cada %: cambiá las cantidades o elegí "Antes, por tanda"', x.nombre, p.nombre;
    end if;
    insert into public.receta_items (producto_id, insumo_id, comercio_id, cantidad) values (p.id, x.id, p.comercio_id, v_cant)
    on conflict do nothing;
    if not found then
      raise exception '% está dos veces en la receta', x.nombre;
    end if;
  end loop;

  if exists (
    with recursive abajo (id) as (
      select ri.insumo_id from public.receta_items ri where ri.producto_id = p.id
      union
      select ri.insumo_id from public.receta_items ri join abajo a on a.id = ri.producto_id
    )
    select 1 from abajo where id = p.id
  ) then
    raise exception 'La receta da vueltas: un ingrediente lleva a su vez %', p.nombre;
  end if;

  -- El que se arma al vender no tiene stock propio; el que se elabora, sí.
  perform set_config('vecired.motivo', 'elaboracion', true);
  if p_forma = 'venta' and p.modo = 'exacto' then
    update public.productos set modo = 'semaforo', semaforo = 'hay', stock = null where id = p.id;
  elsif p_forma = 'tanda' and p.modo <> 'exacto' then
    update public.productos set modo = 'exacto', stock = coalesce(stock, 0) where id = p.id;
  end if;
  perform set_config('vecired.motivo', '', true);
end;
$$;
revoke execute on function public.guardar_receta(bigint, text, numeric, jsonb) from public, anon;
grant execute on function public.guardar_receta(bigint, text, numeric, jsonb) to authenticated;

create function public.borrar_receta(p_producto bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.recetas r where r.producto_id = p_producto and public.puede_en(r.comercio_id, 'productos');
  if not found then
    raise exception 'Receta no encontrada';
  end if;
end;
$$;
revoke execute on function public.borrar_receta(bigint) from public, anon;
grant execute on function public.borrar_receta(bigint) to authenticated;

-- Anotar una tanda. Si falta algún ingrediente avisa; con p_igual la anota
-- igual y baja lo que haya (si el stock está protegido, pide el código).
create function public.elaborar(p_producto bigint, p_cantidad numeric, p_igual boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.productos;
  v_cant numeric;
  v_falta text;
  v_id bigint;
  v_costo numeric;
begin
  select * into p from public.productos where id = p_producto for update;
  if not found or not public.puede_en(p.comercio_id, 'productos') then
    raise exception 'Producto no encontrado';
  end if;
  if not exists (select 1 from public.recetas r where r.producto_id = p.id and r.forma = 'tanda') then
    raise exception '% no tiene una receta para elaborar', p.nombre;
  end if;
  if p.modo <> 'exacto' then
    raise exception 'Para elaborar %, primero ponele stock con cantidad exacta', p.nombre;
  end if;
  v_cant := public.cantidad_de(p.unidad, p_cantidad::text);
  if v_cant is null or v_cant <= 0 or v_cant > 99999 then
    raise exception 'Decí cuánto elaboraste';
  end if;

  perform 1 from public.productos x join public.receta_items ri on ri.insumo_id = x.id where ri.producto_id = p.id order by x.id for update of x;
  select string_agg(format('%s (hacen falta %s y hay %s)', n.nombre, public.texto_cantidad(n.falta, n.unidad), public.texto_cantidad(n.stock, n.unidad)), ', ' order by n.nombre)
  into v_falta
  from (
    select x.nombre, x.unidad, coalesce(x.stock, 0) stock,
      case when x.unidad = 'unidad' then ceil(round(ri.cantidad * v_cant / r.rinde, 3)) else round(ri.cantidad * v_cant / r.rinde, 3) end falta
    from public.recetas r
    join public.receta_items ri on ri.producto_id = r.producto_id
    join public.productos x on x.id = ri.insumo_id
    where r.producto_id = p.id and x.modo = 'exacto'
  ) n
  where n.falta > n.stock;
  if v_falta is not null then
    if not coalesce(p_igual, false) then
      raise exception 'No alcanza: %', v_falta;
    end if;
    perform public.exigir_codigo(p.comercio_id, 'stock', left(format('Elaboró %s %s sin stock suficiente de %s', public.texto_cantidad(v_cant, p.unidad), p.nombre, v_falta), 200));
  end if;

  insert into public.elaboraciones (comercio_id, producto_id, producto_nombre, cantidad, unidad, autor_id)
  values (p.comercio_id, p.id, p.nombre, v_cant, p.unidad, (select auth.uid()))
  returning id into v_id;
  perform public.usar_insumos(p.id, v_cant, 'elaboracion', null, null, v_id);
  select case when count(*) = count(u.costo_unitario) then round(sum(u.cantidad * u.costo_unitario), 2) end into v_costo
  from public.insumos_usados u where u.elaboracion_id = v_id;
  update public.elaboraciones set costo = v_costo where id = v_id;
  perform set_config('vecired.motivo', 'elaboracion', true);
  update public.productos set stock = coalesce(stock, 0) + v_cant where id = p.id returning stock into p.stock;
  perform set_config('vecired.motivo', '', true);
  return jsonb_build_object('id', v_id, 'stock', p.stock, 'costo', v_costo);
end;
$$;
revoke execute on function public.elaborar(bigint, numeric, boolean) from public, anon;
grant execute on function public.elaborar(bigint, numeric, boolean) to authenticated;

create function public.deshacer_elaboracion(p_elaboracion bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e public.elaboraciones;
  p public.productos;
begin
  select * into e from public.elaboraciones where id = p_elaboracion for update;
  if not found or not public.puede_en(e.comercio_id, 'productos') then
    raise exception 'Tanda no encontrada';
  end if;
  if e.anulada_en is not null then
    raise exception 'Esa tanda ya estaba deshecha';
  end if;
  select * into p from public.productos where id = e.producto_id for update;
  if not found or p.modo <> 'exacto' or p.unidad <> e.unidad then
    raise exception 'El producto cambió: corregí el stock a mano';
  end if;
  if coalesce(p.stock, 0) < e.cantidad then
    raise exception 'De % quedan % y la tanda fue de %: ya se vendió una parte. Corregí el stock a mano',
      p.nombre, public.texto_cantidad(coalesce(p.stock, 0), p.unidad), public.texto_cantidad(e.cantidad, e.unidad);
  end if;
  perform set_config('vecired.motivo', 'elaboracion', true);
  update public.productos set stock = stock - e.cantidad where id = p.id;
  perform set_config('vecired.motivo', '', true);
  perform public.devolver_insumos('elaboracion', null, null, e.id);
  update public.elaboraciones set anulada_en = now() where id = e.id;
end;
$$;
revoke execute on function public.deshacer_elaboracion(bigint) from public, anon;
grant execute on function public.deshacer_elaboracion(bigint) to authenticated;

-- Un ingrediente no se borra ni cambia de medida (kilo, unidad) mientras esté
-- en una receta: la cuenta quedaría mal sin que nadie se entere.
create function public.cuidar_insumos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_en text;
begin
  if pg_trigger_depth() > 1 then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  select p.nombre into v_en from public.receta_items ri join public.productos p on p.id = ri.producto_id where ri.insumo_id = old.id order by p.nombre limit 1;
  if v_en is not null then
    raise exception '% es ingrediente de %: sacalo de esa receta primero', old.nombre, v_en;
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if exists (select 1 from public.recetas r where r.producto_id = old.id) then
    raise exception '% tiene una receta: borrala antes de cambiar cómo se vende', old.nombre;
  end if;
  return new;
end;
$$;
revoke execute on function public.cuidar_insumos() from public, anon, authenticated;
create trigger cuidar_insumos_borrar before delete on public.productos
  for each row execute function public.cuidar_insumos();
create trigger cuidar_insumos_unidad before update of unidad on public.productos
  for each row when (new.unidad is distinct from old.unidad)
  execute function public.cuidar_insumos();

-- Al copiar el catálogo a otra sucursal van también las recetas, con los
-- ingredientes que falten allá (los ocultos, como la harina, no se copian solos).
create function public.copiar_recetas(p_origen bigint, p_destino bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.productos;
  v_insumo public.productos;
  r public.recetas;
  v_aca bigint;
begin
  for p in select x.* from public.productos x join public.recetas y on y.producto_id = x.id where x.comercio_id = p_origen loop
    v_aca := public.producto_en(p_destino, p);
    continue when v_aca is null or exists (select 1 from public.recetas y where y.producto_id = v_aca);
    for v_insumo in select y.* from public.receta_items i join public.productos y on y.id = i.insumo_id where i.producto_id = p.id loop
      if public.producto_en(p_destino, v_insumo) is null then
        perform public.copiar_producto(p_destino, v_insumo);
      end if;
    end loop;
    continue when exists (
      select 1 from public.receta_items i join public.productos y on y.id = i.insumo_id
      where i.producto_id = p.id and public.producto_en(p_destino, y) = v_aca);
    select * into r from public.recetas y where y.producto_id = p.id;
    insert into public.recetas (producto_id, comercio_id, forma, rinde) values (v_aca, p_destino, r.forma, r.rinde);
    insert into public.receta_items (producto_id, insumo_id, comercio_id, cantidad)
    select v_aca, public.producto_en(p_destino, x), p_destino, sum(i.cantidad)
    from public.receta_items i join public.productos x on x.id = i.insumo_id
    where i.producto_id = p.id
    group by 2;
  end loop;
end;
$$;
revoke execute on function public.copiar_recetas(bigint, bigint) from public, anon, authenticated;

create function pg_temp.cambiar(p_firma text, p_antes text, p_despues text)
returns void
language plpgsql
as $$
declare
  d text := pg_get_functiondef(p_firma::regprocedure);
begin
  if (length(d) - length(replace(d, p_antes, ''))) <> length(p_antes) then
    raise exception 'En % tiene que estar una sola vez: %', p_firma, p_antes;
  end if;
  execute replace(d, p_antes, p_despues);
end;
$$;
select pg_temp.cambiar('public.copiar_catalogo(bigint,bigint)',
  '  return v_copiados;',
  '  perform public.copiar_recetas(p_origen, p_destino);
  return v_copiados;');
-- Las pérdidas de algo elaborado valen lo que cuesta su receta.
select pg_temp.cambiar('public.anotar_perdida(public.productos,numeric,text,text)',
  '(select pc.precio from public.precios_compra pc where pc.producto_id = p_producto.id)',
  'round(public.costo_de(p_producto.id), 2)');
