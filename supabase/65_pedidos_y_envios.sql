-- Pedidos para llevar y con envío (2026-12-23), función opcional "encargos" de
-- Mi gestión. Es lo que entra por teléfono, WhatsApp o en persona: quién, qué,
-- para cuándo y a dónde. Se llaman "encargos" para no confundirlos con los
-- pedidos a proveedores (pedidos_proveedor) ni con las reservas de VeciRed.
--
-- El pedido no toca el stock ni la caja: eso pasa al cobrarlo, que es una venta
-- común (registrar_venta). El mostrador muestra cuánto hay comprometido.
-- Cobrar y entregar son cosas distintas: se puede pagar antes por transferencia.
-- Si se anula la venta, el pedido vuelve a quedar para cobrar.

create table public.encargos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  numero integer not null,
  tipo text not null check (tipo in ('retira', 'envio')),
  estado text not null default 'anotado' check (estado in ('anotado', 'listo', 'en_camino', 'entregado', 'cancelado')),
  nombre text not null check (char_length(nombre) between 1 and 80),
  telefono text check (char_length(telefono) <= 30),
  direccion text check (char_length(direccion) <= 200),
  cliente_id bigint references public.clientes (id) on delete set null,
  para timestamptz, -- vacío: lo antes posible
  nota text check (char_length(nota) <= 300),
  items jsonb not null check (jsonb_typeof(items) = 'array'), -- [{producto, nombre, cantidad, precio, unidad}]; el envío es un renglón más
  total numeric(12, 2) not null check (total >= 0),
  lista_id bigint references public.listas_precios (id) on delete set null,
  medio text check (medio in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'fiado')), -- cómo dijo que paga
  paga_con numeric(12, 2) check (paga_con > 0),
  repartidor text check (char_length(repartidor) between 1 and 60),
  venta_id bigint references public.ventas (id) on delete set null, -- con venta: ya está cobrado
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  salio_en timestamptz,
  terminado_en timestamptz, -- entregado o cancelado
  unique (comercio_id, numero)
);
create index encargos_abiertos on public.encargos (comercio_id) where estado in ('anotado', 'listo', 'en_camino');
create index encargos_por_fecha on public.encargos (comercio_id, creado_en desc);
create unique index encargos_venta on public.encargos (venta_id) where venta_id is not null;
create index encargos_cliente on public.encargos (cliente_id) where cliente_id is not null;
create index encargos_lista on public.encargos (lista_id) where lista_id is not null;
create index encargos_autor on public.encargos (autor_id);

alter table public.encargos enable row level security;
revoke all on public.encargos from anon, authenticated;
grant select on public.encargos to authenticated;
create policy "encargos: ver" on public.encargos for select to authenticated using (public.puede_en(comercio_id, 'vender'));

-- Anotar un pedido (p_id vacío) o cambiar uno que todavía no se cobró.
create function public.guardar_encargo(p_comercio bigint, p_id bigint, p_datos jsonb, p_items jsonb)
returns table (id bigint, numero integer)
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.encargos;
  it jsonb;
  p public.productos;
  v_items jsonb := '[]';
  v_cant numeric;
  v_precio numeric;
  v_nombre text;
  v_suma numeric := 0;
  v_tipo text := p_datos ->> 'tipo';
  v_quien text := left(trim(coalesce(p_datos ->> 'nombre', '')), 80);
  v_direccion text := nullif(left(trim(coalesce(p_datos ->> 'direccion', '')), 200), '');
  v_cliente bigint := (p_datos ->> 'cliente')::bigint;
  v_lista bigint := (p_datos ->> 'lista')::bigint;
  v_total numeric;
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso para anotar pedidos en este comercio';
  end if;
  if v_tipo is null or v_tipo not in ('retira', 'envio') then
    raise exception 'Elegí si lo pasa a buscar o se lo llevan';
  end if;
  if v_quien = '' then
    raise exception 'Poné a nombre de quién es el pedido';
  end if;
  if v_tipo = 'envio' and v_direccion is null then
    raise exception 'Poné la dirección para el envío';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'El pedido no tiene productos';
  end if;
  if v_cliente is not null and not exists (select 1 from public.clientes c where c.id = v_cliente and c.comercio_id = p_comercio) then
    raise exception 'El cliente no es de este comercio';
  end if;
  if v_lista is not null and not exists (select 1 from public.listas_precios l where l.id = v_lista and l.comercio_id = p_comercio) then
    raise exception 'La lista de precios no es de este comercio';
  end if;

  for it in select * from jsonb_array_elements(p_items) loop
    p := null;
    if it ->> 'producto' is not null then
      select * into p from public.productos x where x.id = (it ->> 'producto')::bigint and x.comercio_id = p_comercio;
      if not found then
        raise exception 'Un producto del pedido no es de este comercio';
      end if;
    end if;
    v_nombre := coalesce(p.nombre, nullif(left(trim(coalesce(it ->> 'nombre', '')), 200), ''), 'Varios');
    v_cant := public.cantidad_de(p.unidad, it ->> 'cantidad');
    v_precio := round(coalesce((it ->> 'precio')::numeric, p.precio, 0), 2);
    if v_cant is null or v_cant <= 0 or v_cant > 9999 then
      raise exception 'Cantidad no válida';
    end if;
    if v_precio < 0 then
      raise exception 'Precio no válido';
    end if;
    v_suma := v_suma + round(v_precio * v_cant, 2);
    v_items := v_items || jsonb_build_object('producto', p.id, 'nombre', v_nombre, 'cantidad', v_cant, 'precio', v_precio, 'unidad', coalesce(p.unidad, 'unidad'));
  end loop;
  -- El total ya trae las promos descontadas: es lo que se le dijo al cliente. El que vale es el de la venta.
  v_total := least(greatest(coalesce((p_datos ->> 'total')::numeric, v_suma), 0), v_suma);

  if p_id is null then
    perform 1 from public.comercios c where c.id = p_comercio for update;
    insert into public.encargos (comercio_id, numero, tipo, nombre, telefono, direccion, cliente_id, para, nota, items, total, lista_id, medio, paga_con, autor_id)
    values (
      p_comercio, (select coalesce(max(x.numero), 0) + 1 from public.encargos x where x.comercio_id = p_comercio), v_tipo, v_quien,
      nullif(left(trim(coalesce(p_datos ->> 'telefono', '')), 30), ''), case when v_tipo = 'envio' then v_direccion end, v_cliente,
      (p_datos ->> 'para')::timestamptz, nullif(left(trim(coalesce(p_datos ->> 'nota', '')), 300), ''), v_items, v_total, v_lista,
      p_datos ->> 'medio', (p_datos ->> 'paga_con')::numeric, (select auth.uid()))
    returning * into e;
  else
    select * into e from public.encargos x where x.id = p_id and x.comercio_id = p_comercio for update;
    if not found then
      raise exception 'Pedido no encontrado';
    end if;
    if e.venta_id is not null then
      raise exception 'El pedido ya está cobrado: para cambiarlo, primero anulá la venta';
    end if;
    if e.estado in ('entregado', 'cancelado') then
      raise exception 'El pedido ya está cerrado';
    end if;
    update public.encargos x set
      tipo = v_tipo, nombre = v_quien, telefono = nullif(left(trim(coalesce(p_datos ->> 'telefono', '')), 30), ''),
      direccion = case when v_tipo = 'envio' then v_direccion end, cliente_id = v_cliente, para = (p_datos ->> 'para')::timestamptz,
      nota = nullif(left(trim(coalesce(p_datos ->> 'nota', '')), 300), ''), items = v_items, total = v_total, lista_id = v_lista,
      medio = p_datos ->> 'medio', paga_con = (p_datos ->> 'paga_con')::numeric, actualizado_en = now(),
      -- Si ahora lo pasa a buscar, ya no está en la calle.
      estado = case when v_tipo = 'retira' and x.estado = 'en_camino' then 'listo' else x.estado end
    where x.id = e.id;
  end if;
  return query select e.id, e.numero;
end;
$$;

-- Pasar el pedido de un paso a otro (también para atrás, si se tocó de más).
create function public.mover_encargo(p_id bigint, p_estado text, p_repartidor text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.encargos;
begin
  select * into e from public.encargos where id = p_id for update;
  if not found or not public.puede_en(e.comercio_id, 'vender') then
    raise exception 'Pedido no encontrado';
  end if;
  if p_estado is null or p_estado not in ('anotado', 'listo', 'en_camino', 'entregado', 'cancelado') then
    raise exception 'Ese paso no existe';
  end if;
  if p_estado = 'en_camino' and e.tipo <> 'envio' then
    raise exception 'Este pedido lo pasan a buscar';
  end if;
  if p_estado = 'entregado' and e.venta_id is null then
    raise exception 'Para entregarlo, primero cobralo';
  end if;
  if p_estado = 'cancelado' and e.venta_id is not null then
    raise exception 'El pedido ya está cobrado: para cancelarlo, primero anulá la venta';
  end if;
  update public.encargos set
    estado = p_estado,
    repartidor = case when p_estado = 'en_camino' then coalesce(nullif(left(trim(coalesce(p_repartidor, '')), 60), ''), repartidor) else repartidor end,
    salio_en = case when p_estado = 'en_camino' then now() else salio_en end,
    terminado_en = case when p_estado in ('entregado', 'cancelado') then now() end,
    actualizado_en = now()
  where id = e.id;
end;
$$;

-- Cobrar el pedido: registra la venta y la deja enganchada, todo o nada, para
-- que no se pueda cobrar dos veces. Lo que lleva queda como se cobró.
create function public.cobrar_encargo(p_encargo bigint, p_entregado boolean, p_items jsonb, p_medio text, p_cliente bigint default null, p_absorbido numeric default 0, p_lista bigint default null)
returns table (venta_id bigint, numero integer, total numeric, faltantes numeric)
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.encargos;
  v record;
begin
  select * into e from public.encargos x where x.id = p_encargo for update;
  if not found or not public.puede_en(e.comercio_id, 'vender') then
    raise exception 'Pedido no encontrado';
  end if;
  if e.venta_id is not null then
    raise exception 'El pedido N.º % ya está cobrado', e.numero;
  end if;
  if e.estado = 'cancelado' then
    raise exception 'El pedido N.º % está cancelado', e.numero;
  end if;
  select * into v from public.registrar_venta(e.comercio_id, p_items, p_medio, p_cliente, p_absorbido, p_lista);
  update public.encargos x set
    venta_id = v.venta_id, total = v.total, medio = p_medio, cliente_id = coalesce(p_cliente, x.cliente_id), lista_id = p_lista, actualizado_en = now(),
    items = (select jsonb_agg(jsonb_build_object('producto', i.producto_id, 'nombre', i.nombre, 'cantidad', i.cantidad, 'precio', i.precio_unitario, 'unidad', i.unidad) order by i.id) from public.venta_items i where i.venta_id = v.venta_id),
    estado = case when p_entregado then 'entregado' else x.estado end,
    terminado_en = case when p_entregado then now() else x.terminado_en end
  where x.id = e.id;
  return query select v.venta_id, v.numero, v.total, v.faltantes;
end;
$$;

-- Si se anula la venta, el pedido vuelve a quedar para cobrar.
create function public.encargo_de_venta_anulada()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  update public.encargos set
    venta_id = null, actualizado_en = now(),
    estado = case when estado = 'entregado' then 'listo' else estado end,
    terminado_en = case when estado = 'entregado' then null else terminado_en end
  where venta_id = new.id;
  return new;
end;
$$;
create trigger encargo_de_venta_anulada after update of anulada_en on public.ventas
  for each row when (new.anulada_en is not null and old.anulada_en is null) execute function public.encargo_de_venta_anulada();

-- Direcciones y teléfonos de la gente: a los 90 días de terminado el pedido ya
-- no hacen falta y se borran (el pedido queda, con el nombre y lo que llevó).
create function public.olvidar_datos_encargos()
returns void
language sql
security definer
set search_path to ''
as $$
  update public.encargos set telefono = null, direccion = null, nota = null
  where terminado_en < now() - interval '90 days' and (telefono is not null or direccion is not null or nota is not null);
$$;
select cron.schedule('olvidar-datos-encargos', '15 7 * * *', 'select public.olvidar_datos_encargos()');

revoke all on function public.guardar_encargo(bigint, bigint, jsonb, jsonb) from public, anon;
revoke all on function public.mover_encargo(bigint, text, text) from public, anon;
revoke all on function public.cobrar_encargo(bigint, boolean, jsonb, text, bigint, numeric, bigint) from public, anon;
revoke all on function public.encargo_de_venta_anulada() from public, anon, authenticated;
revoke all on function public.olvidar_datos_encargos() from public, anon, authenticated;
grant execute on function public.guardar_encargo(bigint, bigint, jsonb, jsonb) to authenticated;
grant execute on function public.mover_encargo(bigint, text, text) to authenticated;
grant execute on function public.cobrar_encargo(bigint, boolean, jsonb, text, bigint, numeric, bigint) to authenticated;
