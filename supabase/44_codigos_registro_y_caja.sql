-- Códigos de autorización, registro de cambios, vendedor, color y "absorbido"
-- (2026-12-10).
--
-- 1. Color de cada producto (para filtrar en el mostrador; el talle va en "medida").
-- 2. Ventas: "absorbido" = plata que el comercio no cobró porque no tenía
--    cambio (se le bonificó al cliente). La caja la descuenta y el cierre la muestra.
--    Caja: movimiento nuevo "absorbido" para anotarlo después.
-- 3. Códigos: el dueño elige dos códigos (el suyo y el del encargado). Si hay
--    códigos, las acciones que el dueño marque (anular, devolver, cambiar
--    precios, stock, facturas…) piden uno de los dos: se desbloquea por 3
--    minutos para esa cuenta. Lo controla la base con disparadores, así no se
--    puede saltear por ningún lado.
-- 4. Registro de cambios: todo lo sensible queda anotado (quién, con qué
--    código, qué cambió). Lo ve solo el dueño.

-- ---------------------------------------------------------------------
-- 1. Color
-- ---------------------------------------------------------------------
alter table public.productos add column color text check (length(color) <= 40);

-- ---------------------------------------------------------------------
-- 2. Absorbido
-- ---------------------------------------------------------------------
alter table public.ventas add column absorbido numeric(12, 2) not null default 0 check (absorbido >= 0);
alter table public.caja_movimientos drop constraint caja_movimientos_tipo_check;
alter table public.caja_movimientos add constraint caja_movimientos_tipo_check check (tipo in ('gasto', 'retiro', 'ingreso', 'absorbido'));

-- ---------------------------------------------------------------------
-- 3. Códigos y registro
-- ---------------------------------------------------------------------
create table public.codigos_comercio (
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  rol text not null check (rol in ('dueno', 'encargado')),
  hash text not null,
  actualizado_en timestamptz not null default now(),
  primary key (comercio_id, rol)
);
alter table public.codigos_comercio enable row level security;
revoke all on public.codigos_comercio from anon, authenticated;

-- Qué acciones piden código (las elige el dueño).
create table public.seguridad_comercio (
  comercio_id bigint primary key references public.comercios (id) on delete cascade,
  exigir text[] not null
);
alter table public.seguridad_comercio enable row level security;
revoke all on public.seguridad_comercio from anon, authenticated;

create table public.desbloqueos (
  usuario_id uuid not null references auth.users (id) on delete cascade,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  rol text not null,
  hasta timestamptz not null,
  primary key (usuario_id, comercio_id)
);
create index on public.desbloqueos (comercio_id);
alter table public.desbloqueos enable row level security;
revoke all on public.desbloqueos from anon, authenticated;

create table public.registro_cambios (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  usuario_id uuid default auth.uid() references auth.users (id) on delete set null,
  autorizo text check (autorizo in ('dueno', 'encargado')), -- con qué código se autorizó (null: no hizo falta)
  accion text not null,
  detalle text check (length(detalle) <= 500),
  creado_en timestamptz not null default now()
);
create index on public.registro_cambios (comercio_id, creado_en desc);
create index on public.registro_cambios (usuario_id) where usuario_id is not null;
alter table public.registro_cambios enable row level security;
create policy "registro: lo ve el dueño" on public.registro_cambios for select to authenticated using (public.es_dueno(comercio_id));
revoke all on public.registro_cambios from anon;
revoke insert, update, delete on public.registro_cambios from authenticated;

-- Las que piden código si el dueño no eligió otras.
create function public.exigir_por_defecto()
returns text[] language sql immutable set search_path = ''
as $$ select array['anular', 'devolver', 'precios', 'precio_venta', 'stock', 'compras', 'caja', 'borrar']::text[] $$;

-- Quién desbloqueó (dueno/encargado) esta cuenta en este comercio, si sigue vigente.
create function public.desbloqueado(p_comercio bigint)
returns text language sql stable security definer set search_path = ''
as $$
  select d.rol from public.desbloqueos d
  where d.usuario_id = (select auth.uid()) and d.comercio_id = p_comercio and d.hasta > now()
$$;

-- Controla una acción sensible y la anota. Si el comercio tiene códigos y la
-- acción los pide, sin desbloqueo vigente corta todo con PIDE_CODIGO:accion.
-- Solo aplica a quien está en el comercio (no a la base, cron o administración).
create function public.exigir_codigo(p_comercio bigint, p_accion text, p_detalle text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_rol text;
begin
  if (select auth.uid()) is null or not public.puede_en(p_comercio, 'vender') then
    return;
  end if;
  v_rol := public.desbloqueado(p_comercio);
  if v_rol is null
     and exists (select 1 from public.codigos_comercio c where c.comercio_id = p_comercio)
     and p_accion = any (coalesce((select s.exigir from public.seguridad_comercio s where s.comercio_id = p_comercio), public.exigir_por_defecto())) then
    raise exception 'PIDE_CODIGO:%', p_accion;
  end if;
  insert into public.registro_cambios (comercio_id, usuario_id, autorizo, accion, detalle)
  values (p_comercio, (select auth.uid()), v_rol, p_accion, left(p_detalle, 500));
end;
$$;
revoke execute on function public.exigir_codigo(bigint, text, text) from public, anon, authenticated;

-- Para anular y devolver: quien tiene el permiso puede; quien solo vende,
-- con el código del dueño o del encargado.
create function public.puede_o_codigo(p_comercio bigint, p_permiso text, p_accion text)
returns boolean language plpgsql stable security definer set search_path = ''
as $$
begin
  if public.puede_en(p_comercio, p_permiso) then
    return true;
  end if;
  if public.puede_en(p_comercio, 'vender') then
    if public.desbloqueado(p_comercio) is not null then
      return true;
    end if;
    raise exception 'PIDE_CODIGO:%', p_accion;
  end if;
  return false;
end;
$$;
revoke execute on function public.puede_o_codigo(bigint, text, text) from public, anon, authenticated;

-- Desbloquear con un código: 3 minutos para esta cuenta. Devuelve vacío si el
-- código no es correcto (y lo anota). Cinco errores en 10 minutos: espera.
create function public.desbloquear(p_comercio bigint, p_codigo text)
returns table (rol text, hasta timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_rol text;
  v_hasta timestamptz := now() + interval '3 minutes';
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso en este comercio';
  end if;
  if (select count(*) from public.registro_cambios r
      where r.comercio_id = p_comercio and r.accion = 'codigo_incorrecto' and r.creado_en > now() - interval '10 minutes') >= 5 then
    raise exception 'Pusieron 5 veces un código incorrecto. Esperá 10 minutos y probá de nuevo.';
  end if;
  select c.rol into v_rol from public.codigos_comercio c
  where c.comercio_id = p_comercio and c.hash = extensions.crypt(coalesce(p_codigo, ''), c.hash)
  order by c.rol = 'dueno' desc limit 1;
  if v_rol is null then
    insert into public.registro_cambios (comercio_id, usuario_id, accion, detalle)
    values (p_comercio, (select auth.uid()), 'codigo_incorrecto', 'Pusieron un código incorrecto');
    return;
  end if;
  insert into public.desbloqueos (usuario_id, comercio_id, rol, hasta)
  values ((select auth.uid()), p_comercio, v_rol, v_hasta)
  on conflict (usuario_id, comercio_id) do update set rol = excluded.rol, hasta = excluded.hasta;
  return query select v_rol, v_hasta;
end;
$$;
revoke execute on function public.desbloquear(bigint, text) from public, anon;
grant execute on function public.desbloquear(bigint, text) to authenticated;

create function public.bloquear(p_comercio bigint)
returns void language sql security definer set search_path = ''
as $$ delete from public.desbloqueos where usuario_id = (select auth.uid()) and comercio_id = p_comercio $$;
revoke execute on function public.bloquear(bigint) from public, anon;
grant execute on function public.bloquear(bigint) to authenticated;

-- Lo que el panel necesita saber (sin mostrar los códigos).
create function public.estado_codigos(p_comercio bigint)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select case when public.puede_en(p_comercio, 'vender') then jsonb_build_object(
    'dueno', exists (select 1 from public.codigos_comercio c where c.comercio_id = p_comercio and c.rol = 'dueno'),
    'encargado', exists (select 1 from public.codigos_comercio c where c.comercio_id = p_comercio and c.rol = 'encargado'),
    'exigir', to_jsonb(coalesce((select s.exigir from public.seguridad_comercio s where s.comercio_id = p_comercio), public.exigir_por_defecto())),
    'rol', public.desbloqueado(p_comercio),
    'hasta', (select d.hasta from public.desbloqueos d where d.usuario_id = (select auth.uid()) and d.comercio_id = p_comercio and d.hasta > now())
  ) end
$$;
revoke execute on function public.estado_codigos(bigint) from public, anon;
grant execute on function public.estado_codigos(bigint) to authenticated;

-- Solo el dueño: crear, cambiar o borrar (p_codigo null) un código.
create function public.fijar_codigo(p_comercio bigint, p_rol text, p_codigo text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_dueno(p_comercio) then
    raise exception 'Solo el dueño puede cambiar los códigos';
  end if;
  if p_rol not in ('dueno', 'encargado') then
    raise exception 'Código no válido';
  end if;
  if p_codigo is null then
    delete from public.codigos_comercio where comercio_id = p_comercio and rol = p_rol;
    insert into public.registro_cambios (comercio_id, accion, detalle)
    values (p_comercio, 'codigos', 'Borró el código ' || case p_rol when 'dueno' then 'del dueño' else 'del encargado' end);
    return;
  end if;
  if p_codigo !~ '^\d{4,8}$' then
    raise exception 'El código tiene que tener de 4 a 8 números';
  end if;
  if exists (select 1 from public.codigos_comercio c where c.comercio_id = p_comercio and c.rol <> p_rol and c.hash = extensions.crypt(p_codigo, c.hash)) then
    raise exception 'Los dos códigos tienen que ser distintos';
  end if;
  insert into public.codigos_comercio (comercio_id, rol, hash)
  values (p_comercio, p_rol, extensions.crypt(p_codigo, extensions.gen_salt('bf')))
  on conflict (comercio_id, rol) do update set hash = excluded.hash, actualizado_en = now();
  -- Los desbloqueos vigentes dejan de valer.
  delete from public.desbloqueos where comercio_id = p_comercio;
  insert into public.registro_cambios (comercio_id, accion, detalle)
  values (p_comercio, 'codigos', 'Cambió el código ' || case p_rol when 'dueno' then 'del dueño' else 'del encargado' end);
end;
$$;
revoke execute on function public.fijar_codigo(bigint, text, text) from public, anon;
grant execute on function public.fijar_codigo(bigint, text, text) to authenticated;

create function public.fijar_exigir(p_comercio bigint, p_acciones text[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_dueno(p_comercio) then
    raise exception 'Solo el dueño puede elegir qué pide código';
  end if;
  insert into public.seguridad_comercio (comercio_id, exigir)
  values (p_comercio, coalesce(p_acciones, '{}'))
  on conflict (comercio_id) do update set exigir = excluded.exigir;
  insert into public.registro_cambios (comercio_id, accion, detalle)
  values (p_comercio, 'codigos', 'Cambió qué acciones piden código: ' || coalesce(nullif(array_to_string(p_acciones, ', '), ''), 'ninguna'));
end;
$$;
revoke execute on function public.fijar_exigir(bigint, text[]) from public, anon;
grant execute on function public.fijar_exigir(bigint, text[]) to authenticated;

-- Nombres de quienes trabajan en el comercio (dueño y equipo): para mostrarle
-- al dueño quién vendió y quién cambió cada cosa.
create function public.personas_comercio(p_comercio bigint)
returns table (usuario_id uuid, nombre text, rol text)
language sql stable security definer set search_path = ''
as $$
  select c.dueno_id, coalesce(nullif(p.nombre, ''), split_part(u.email, '@', 1))::text, 'dueno'::text
  from public.comercios c join auth.users u on u.id = c.dueno_id left join public.perfiles p on p.id = c.dueno_id
  where c.id = p_comercio and public.es_dueno(p_comercio)
  union all
  select m.usuario_id, coalesce(nullif(p.nombre, ''), split_part(u.email, '@', 1))::text, m.rol
  from public.comercio_miembros m join auth.users u on u.id = m.usuario_id left join public.perfiles p on p.id = m.usuario_id
  where m.comercio_id = p_comercio and public.es_dueno(p_comercio)
$$;
revoke execute on function public.personas_comercio(bigint) from public, anon;
grant execute on function public.personas_comercio(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- Disparadores: controlan y anotan
-- ---------------------------------------------------------------------
create function public.controlar_producto()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_motivo text := coalesce(nullif(current_setting('vecired.motivo', true), ''), '');
begin
  if tg_op = 'DELETE' then
    -- Al borrar el comercio entero (en cascada) no se controla.
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    perform public.exigir_codigo(old.comercio_id, 'borrar', 'Borró el producto ' || old.nombre);
    return old;
  end if;
  if new.precio is distinct from old.precio then
    perform public.exigir_codigo(new.comercio_id, 'precios',
      format('%s: precio de venta de %s a %s', new.nombre, coalesce('$' || old.precio::text, 'a consultar'), coalesce('$' || new.precio::text, 'a consultar')));
  end if;
  -- Stock a mano (no por ventas, reservas, compras ni devoluciones).
  if v_motivo = '' and new.modo = 'exacto' and coalesce(new.stock, 0) is distinct from (case when old.modo = 'exacto' then coalesce(old.stock, 0) else -1 end) then
    perform public.exigir_codigo(new.comercio_id, 'stock',
      format('%s: stock de %s a %s', new.nombre, case when old.modo = 'exacto' then coalesce(old.stock, 0)::text else 'sin contar' end, coalesce(new.stock, 0)));
  end if;
  if new.nombre is distinct from old.nombre then
    perform public.exigir_codigo(new.comercio_id, 'datos', format('Cambió el nombre "%s" por "%s"', old.nombre, new.nombre));
  end if;
  return new;
end;
$$;
create trigger controlar_producto before update or delete on public.productos
  for each row execute function public.controlar_producto();

create function public.controlar_venta()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.anulada_en is not null and old.anulada_en is null then
    perform public.exigir_codigo(new.comercio_id, 'anular', format('Anuló la venta N.º %s (%s)', lpad(new.numero::text, 5, '0'), '$' || new.total));
  end if;
  return new;
end;
$$;
create trigger controlar_venta before update on public.ventas
  for each row execute function public.controlar_venta();

create function public.controlar_devolucion()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.exigir_codigo(new.comercio_id, 'devolver',
    format('Devolución de la venta N.º %s', (select lpad(v.numero::text, 5, '0') from public.ventas v where v.id = new.venta_id)));
  return new;
end;
$$;
create trigger controlar_devolucion after insert on public.devoluciones
  for each row execute function public.controlar_devolucion();

create function public.controlar_compra()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    -- Al borrar el comercio entero (en cascada) no se controla.
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    perform public.exigir_codigo(old.comercio_id, 'compras', format('Borró la compra del %s (%s)', to_char(old.creada_en at time zone 'America/Argentina/Buenos_Aires', 'DD/MM'), '$' || old.total));
    return old;
  end if;
  perform public.exigir_codigo(new.comercio_id, 'compras',
    format('Modificó la factura de la compra del %s%s', to_char(new.creada_en at time zone 'America/Argentina/Buenos_Aires', 'DD/MM'),
      case when new.total_factura is distinct from old.total_factura then format(' (total de %s a %s)', coalesce(old.total_factura::text, '—'), coalesce(new.total_factura::text, '—')) else '' end));
  return new;
end;
$$;
create trigger controlar_compra before update or delete on public.compras
  for each row execute function public.controlar_compra();

create function public.controlar_precio_compra()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_comercio bigint := coalesce(new.comercio_id, old.comercio_id);
  v_nombre text := (select p.nombre from public.productos p where p.id = coalesce(new.producto_id, old.producto_id));
begin
  -- Al cargar una compra se actualiza solo: eso no pide código.
  if coalesce(current_setting('vecired.motivo', true), '') = 'compra' then
    return coalesce(new, old);
  end if;
  if tg_op = 'UPDATE' and new.precio = old.precio then
    return new;
  end if;
  perform public.exigir_codigo(v_comercio, 'precios',
    format('%s: precio de compra de %s a %s', coalesce(v_nombre, 'producto'),
      case when tg_op = 'INSERT' then 'sin precio' else '$' || old.precio end,
      case when tg_op = 'DELETE' then 'sin precio' else '$' || new.precio end));
  return coalesce(new, old);
end;
$$;
create trigger controlar_precio_compra before insert or update or delete on public.precios_compra
  for each row execute function public.controlar_precio_compra();

create function public.controlar_caja()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_tipo text := case coalesce(new.tipo, old.tipo) when 'ingreso' then 'Ingreso' when 'retiro' then 'Retiro' when 'gasto' then 'Gasto' else 'Absorbido' end;
begin
  if tg_op = 'DELETE' then
    -- Al borrar el comercio entero (en cascada) no se controla.
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    perform public.exigir_codigo(old.comercio_id, 'caja', format('Borró de la caja: %s de %s (%s)', v_tipo, '$' || old.monto, old.concepto));
    return old;
  end if;
  perform public.exigir_codigo(new.comercio_id, case when new.tipo in ('retiro', 'gasto') then 'retiros' when new.tipo = 'absorbido' then 'absorbido' else 'caja_ingreso' end,
    format('%s de %s en la caja (%s)', v_tipo, '$' || new.monto, new.concepto));
  return new;
end;
$$;
create trigger controlar_caja before insert or delete on public.caja_movimientos
  for each row execute function public.controlar_caja();

create function public.controlar_cierre()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform public.exigir_codigo(new.comercio_id, 'cierre',
    format('Cerró la caja: esperado %s, contado %s', '$' || new.efectivo_esperado, '$' || new.efectivo_contado));
  return new;
end;
$$;
create trigger controlar_cierre after insert on public.caja_cierres
  for each row execute function public.controlar_cierre();

create function public.controlar_cliente()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if pg_trigger_depth() > 1 then
    return old;
  end if;
  perform public.exigir_codigo(old.comercio_id, 'borrar', 'Borró el cliente ' || old.nombre);
  return old;
end;
$$;
create trigger controlar_cliente before delete on public.clientes
  for each row execute function public.controlar_cliente();

create function public.controlar_comercio()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (new.nombre, new.direccion, new.whatsapp, new.rubro) is distinct from (old.nombre, old.direccion, old.whatsapp, old.rubro) then
    perform public.exigir_codigo(new.id, 'comercio', 'Cambió los datos del comercio'
      || case when new.nombre is distinct from old.nombre then format(' · nombre: "%s" → "%s"', old.nombre, new.nombre) else '' end
      || case when new.direccion is distinct from old.direccion then format(' · dirección: "%s" → "%s"', old.direccion, new.direccion) else '' end
      || case when new.whatsapp is distinct from old.whatsapp then format(' · WhatsApp: %s → %s', old.whatsapp, new.whatsapp) else '' end);
  end if;
  return new;
end;
$$;
create trigger controlar_comercio before update on public.comercios
  for each row execute function public.controlar_comercio();

-- Las funciones de los disparadores no se llaman sueltas.
revoke execute on function public.controlar_producto(), public.controlar_venta(), public.controlar_devolucion(), public.controlar_compra(),
  public.controlar_precio_compra(), public.controlar_caja(), public.controlar_cierre(), public.controlar_cliente(), public.controlar_comercio()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Anular y devolver: quien solo vende, con código
-- ---------------------------------------------------------------------
do $$
declare
  d text;
begin
  d := pg_get_functiondef('public.anular_venta(bigint)'::regprocedure);
  if position('not public.puede_en(v.comercio_id, ''productos'')' in d) = 0 then
    raise exception 'anular_venta cambió: revisar la migración';
  end if;
  execute replace(d, 'not public.puede_en(v.comercio_id, ''productos'')', 'not public.puede_o_codigo(v.comercio_id, ''productos'', ''anular'')');

  d := pg_get_functiondef('public.devolver_venta(bigint, jsonb, text, text)'::regprocedure);
  if position('not public.puede_en(v.comercio_id, ''productos'')' in d) = 0 then
    raise exception 'devolver_venta cambió: revisar la migración';
  end if;
  execute replace(d, 'not public.puede_en(v.comercio_id, ''productos'')', 'not public.puede_o_codigo(v.comercio_id, ''productos'', ''devolver'')');
end;
$$;

-- ---------------------------------------------------------------------
-- registrar_venta: con lo absorbido y control del precio cambiado
-- ---------------------------------------------------------------------
drop function public.registrar_venta(bigint, jsonb, text, bigint);
create function public.registrar_venta(p_comercio bigint, p_items jsonb, p_medio text, p_cliente bigint default null, p_absorbido numeric default 0)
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
  if v_absorbido < 0 then
    raise exception 'Lo absorbido no puede ser negativo';
  end if;
  if v_absorbido > 0 and p_medio = 'fiado' then
    raise exception 'En una venta fiada no se absorbe nada';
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
      -- Precio distinto al de la lista (y al de la oferta vigente): se controla.
      if p.precio is not null and v_precio <> p.precio and v_precio <> coalesce(public.precio_vigente(p.id), p.precio) then
        v_cambios := v_cambios || format('%s de $%s a $%s', p.nombre, p.precio, v_precio);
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
revoke execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric) to authenticated;
