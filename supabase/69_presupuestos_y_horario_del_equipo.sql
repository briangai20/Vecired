-- Presupuestos, dirección en los pases y horario de ingreso del equipo (2026-12-24).
-- 1. Los pases entre sucursales dicen a qué dirección fue la mercadería (las
--    sucursales suelen llamarse igual) y "fiado" pasa a ser "cuenta corriente".
-- 2. Presupuestos: función opcional de Mi gestión. No tocan el stock ni la caja.
-- 3. El equipo (encargados y empleados) entra solo en el horario del local, una
--    hora antes y una después. Fuera de eso, con un código que da el dueño.
--    Lo controla puede_en, así que vale para todo y no solo para la pantalla.

-- ---------------------------------------------------------------------
-- 1. Nombre y dirección del local en el historial de stock
-- ---------------------------------------------------------------------
create function public.nombre_local(p_comercio bigint)
returns text
language sql
stable
security definer
set search_path to ''
as $$
  select nombre || ' (' || direccion || ')' from public.comercios where id = p_comercio;
$$;
revoke all on function public.nombre_local(bigint) from public, anon, authenticated;

-- Se cambia solo esa parte, sobre las funciones como están hoy en la base.
do $$
declare
  c record;
  v_antes text;
  v_despues text;
begin
  for c in
    select * from (values
      ('public.despachar_items(public.pases, jsonb)', '(select nombre from public.comercios where id = p_pase.destino_id)', 'public.nombre_local(p_pase.destino_id)'),
      ('public.recibir_pase(bigint, bigint)', '(select nombre from public.comercios where id = v.origen_id)', 'public.nombre_local(v.origen_id)'),
      ('public.cancelar_pase(bigint, bigint)', '(select nombre from public.comercios where id = v.destino_id)', 'public.nombre_local(v.destino_id)'),
      ('public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint)', 'Para fiar, elegí el cliente', 'Para cobrarlo a cuenta corriente, elegí el cliente'),
      ('public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint)', 'En una venta fiada no se absorbe nada', 'En una venta a cuenta corriente no se absorbe nada')
    ) x (funcion, viejo, nuevo)
  loop
    v_antes := pg_get_functiondef(c.funcion::regprocedure);
    v_despues := replace(v_antes, c.viejo, c.nuevo);
    if v_antes = v_despues then
      raise exception 'No se encontró "%" en %', c.viejo, c.funcion;
    end if;
    execute v_despues;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Presupuestos
-- ---------------------------------------------------------------------
create table public.presupuestos (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  numero integer not null,
  enlace uuid not null default gen_random_uuid() unique, -- para que el cliente lo vea sin cuenta
  nombre text check (char_length(nombre) between 1 and 80),
  telefono text check (char_length(telefono) <= 30),
  cliente_id bigint references public.clientes (id) on delete set null,
  nota text check (char_length(nota) <= 500),
  items jsonb not null check (jsonb_typeof(items) = 'array'), -- [{producto, nombre, cantidad, precio, unidad}]
  subtotal numeric(12, 2) not null check (subtotal >= 0),
  total numeric(12, 2) not null check (total >= 0), -- con las promos descontadas
  medio text check (medio in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'otro', 'fiado')), -- con qué medio de pago vale ese total
  lista_id bigint references public.listas_precios (id) on delete set null,
  vence date not null,
  venta_id bigint references public.ventas (id) on delete set null, -- si se vendió (y la venta no se anuló)
  cancelado_en timestamptz,
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  actualizado_en timestamptz not null default now(),
  unique (comercio_id, numero)
);
create index presupuestos_por_fecha on public.presupuestos (comercio_id, creado_en desc);
create index presupuestos_venta on public.presupuestos (venta_id) where venta_id is not null;
create index presupuestos_cliente on public.presupuestos (cliente_id) where cliente_id is not null;
create index presupuestos_lista on public.presupuestos (lista_id) where lista_id is not null;
create index presupuestos_autor on public.presupuestos (autor_id);

alter table public.presupuestos enable row level security;
revoke all on public.presupuestos from anon, authenticated;
grant select on public.presupuestos to authenticated;
create policy "presupuestos: ver" on public.presupuestos for select to authenticated using (public.puede_en(comercio_id, 'vender'));

-- Hacer un presupuesto (p_id vacío) o cambiar uno que no se vendió.
create function public.guardar_presupuesto(p_comercio bigint, p_id bigint, p_datos jsonb, p_items jsonb)
returns table (id bigint, numero integer)
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.presupuestos;
  it jsonb;
  p public.productos;
  v_items jsonb := '[]';
  v_cant numeric;
  v_precio numeric;
  v_nombre text;
  v_suma numeric := 0;
  v_total numeric;
  v_cliente bigint := (p_datos ->> 'cliente')::bigint;
  v_lista bigint := (p_datos ->> 'lista')::bigint;
  v_dias integer := (p_datos ->> 'dias')::integer;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso para hacer presupuestos en este comercio';
  end if;
  if v_dias is null or v_dias not between 0 and 180 then
    raise exception 'Poné por cuántos días vale: de 0 (solo hoy) a 180';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'El presupuesto no tiene productos';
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
        raise exception 'Un producto del presupuesto no es de este comercio';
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
  v_total := least(greatest(coalesce((p_datos ->> 'total')::numeric, v_suma), 0), v_suma);

  if p_id is null then
    perform 1 from public.comercios c where c.id = p_comercio for update;
    insert into public.presupuestos (comercio_id, numero, nombre, telefono, cliente_id, nota, items, subtotal, total, medio, lista_id, vence, autor_id)
    values (
      p_comercio, (select coalesce(max(x.numero), 0) + 1 from public.presupuestos x where x.comercio_id = p_comercio),
      nullif(left(trim(coalesce(p_datos ->> 'nombre', '')), 80), ''), nullif(left(trim(coalesce(p_datos ->> 'telefono', '')), 30), ''), v_cliente,
      nullif(left(trim(coalesce(p_datos ->> 'nota', '')), 500), ''), v_items, v_suma, v_total, p_datos ->> 'medio', v_lista, v_hoy + v_dias, (select auth.uid()))
    returning * into e;
  else
    select * into e from public.presupuestos x where x.id = p_id and x.comercio_id = p_comercio for update;
    if not found then
      raise exception 'Presupuesto no encontrado';
    end if;
    if exists (select 1 from public.ventas w where w.id = e.venta_id and w.anulada_en is null) then
      raise exception 'Este presupuesto ya se vendió: hacé uno nuevo';
    end if;
    update public.presupuestos x set
      nombre = nullif(left(trim(coalesce(p_datos ->> 'nombre', '')), 80), ''), telefono = nullif(left(trim(coalesce(p_datos ->> 'telefono', '')), 30), ''),
      cliente_id = v_cliente, nota = nullif(left(trim(coalesce(p_datos ->> 'nota', '')), 500), ''), items = v_items, subtotal = v_suma, total = v_total,
      medio = p_datos ->> 'medio', lista_id = v_lista, vence = v_hoy + v_dias, cancelado_en = null, actualizado_en = now()
    where x.id = e.id;
  end if;
  return query select e.id, e.numero;
end;
$$;

-- El cliente aceptó y se cobró en el mostrador: queda anotado con qué venta.
create function public.presupuesto_vendido(p_id bigint, p_venta bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.presupuestos;
begin
  select * into e from public.presupuestos where id = p_id for update;
  if not found or not public.puede_en(e.comercio_id, 'vender') then
    raise exception 'Presupuesto no encontrado';
  end if;
  if not exists (select 1 from public.ventas v where v.id = p_venta and v.comercio_id = e.comercio_id and v.anulada_en is null) then
    raise exception 'Venta no encontrada';
  end if;
  if exists (select 1 from public.ventas v where v.id = e.venta_id and v.anulada_en is null) then
    raise exception 'Este presupuesto ya se vendió';
  end if;
  update public.presupuestos set venta_id = p_venta, cancelado_en = null, actualizado_en = now() where id = e.id;
end;
$$;

-- Darlo por cancelado (p_cancelar falso: vuelve a estar vigente).
create function public.cancelar_presupuesto(p_id bigint, p_cancelar boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  e public.presupuestos;
begin
  select * into e from public.presupuestos where id = p_id for update;
  if not found or not public.puede_en(e.comercio_id, 'vender') then
    raise exception 'Presupuesto no encontrado';
  end if;
  if exists (select 1 from public.ventas v where v.id = e.venta_id and v.anulada_en is null) then
    raise exception 'Este presupuesto ya se vendió';
  end if;
  update public.presupuestos set cancelado_en = case when p_cancelar then now() end, actualizado_en = now() where id = e.id;
end;
$$;

-- Lo que ve el cliente con el enlace: sin su teléfono ni nada interno.
create function public.ver_presupuesto(p_enlace uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'comercio', jsonb_build_object('nombre', c.nombre, 'rubro', c.rubro, 'direccion', c.direccion, 'whatsapp', c.whatsapp, 'logo', c.logo_url),
    'numero', p.numero, 'nombre', p.nombre, 'nota', p.nota,
    'items', (select jsonb_agg(i - 'producto') from jsonb_array_elements(p.items) i),
    'subtotal', p.subtotal, 'total', p.total, 'medio', p.medio, 'vence', p.vence, 'creado', p.actualizado_en, 'cancelado', p.cancelado_en is not null)
  from public.presupuestos p join public.comercios c on c.id = p.comercio_id
  where p.enlace = p_enlace and c.dado_de_baja_en is null;
$$;

-- El teléfono y la nota no hacen falta para siempre: a los 90 días de vencido se borran.
create function public.olvidar_datos_presupuestos()
returns void
language sql
security definer
set search_path to ''
as $$
  update public.presupuestos set telefono = null, nota = null
  where vence < current_date - 90 and (telefono is not null or nota is not null);
$$;
select cron.schedule('olvidar-datos-presupuestos', '20 7 * * *', 'select public.olvidar_datos_presupuestos()');

revoke all on function public.guardar_presupuesto(bigint, bigint, jsonb, jsonb) from public, anon;
revoke all on function public.presupuesto_vendido(bigint, bigint) from public, anon;
revoke all on function public.cancelar_presupuesto(bigint, boolean) from public, anon;
revoke all on function public.olvidar_datos_presupuestos() from public, anon, authenticated;
revoke all on function public.ver_presupuesto(uuid) from public;
grant execute on function public.guardar_presupuesto(bigint, bigint, jsonb, jsonb) to authenticated;
grant execute on function public.presupuesto_vendido(bigint, bigint) to authenticated;
grant execute on function public.cancelar_presupuesto(bigint, boolean) to authenticated;
grant execute on function public.ver_presupuesto(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Horario de ingreso del equipo
-- ---------------------------------------------------------------------
-- Prendido de entrada; el dueño lo puede apagar en Equipo. Sin horarios
-- cargados no se corta a nadie.
alter table public.seguridad_comercio
  add column horario_equipo boolean not null default true,
  alter column exigir set default public.exigir_por_defecto();

-- Códigos de un solo uso para entrar fuera de hora. El código se muestra una
-- vez, al crearlo; acá queda solo su huella.
create table public.codigos_ingreso (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  hash text not null,
  horas smallint not null check (horas between 1 and 12), -- cuánto puede quedarse desde que lo pone
  creado_en timestamptz not null default now(),
  vence_en timestamptz not null default now() + interval '24 hours', -- hasta cuándo se puede usar
  usado_por uuid references auth.users (id) on delete cascade,
  usado_en timestamptz,
  hasta timestamptz -- hasta cuándo deja entrar a quien lo usó
);
create index codigos_ingreso_comercio on public.codigos_ingreso (comercio_id, creado_en desc);
create index codigos_ingreso_usado on public.codigos_ingreso (usado_por, comercio_id, hasta) where usado_por is not null;
alter table public.codigos_ingreso enable row level security;
revoke all on public.codigos_ingreso from anon, authenticated;
grant select (id, comercio_id, horas, creado_en, vence_en, usado_por, usado_en, hasta) on public.codigos_ingreso to authenticated;
create policy "codigos de ingreso: los ve el dueño" on public.codigos_ingreso for select to authenticated using (public.es_dueno(comercio_id));

-- En qué anda el horario de esta persona del equipo: si puede entrar, hasta
-- cuándo (vacío: sin límite) y cuándo vuelve a poder.
create function public.ingreso_del_equipo(p_comercio bigint, p_usuario uuid)
returns table (puede boolean, hasta timestamptz, abre timestamptz)
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_codigo timestamptz;
begin
  if exists (select 1 from public.seguridad_comercio s where s.comercio_id = p_comercio and not s.horario_equipo)
     or not exists (select 1 from public.horarios h where h.comercio_id = p_comercio) then
    return query select true, null::timestamptz, null::timestamptz;
    return;
  end if;
  select max(c.hasta) into v_codigo from public.codigos_ingreso c where c.usado_por = p_usuario and c.comercio_id = p_comercio and c.hasta > now();
  return query
    with turnos as (
      select (d.dia + h.abre) at time zone 'America/Argentina/Buenos_Aires' - interval '1 hour' as desde,
             (d.dia + case when h.cierra > h.abre then 0 else 1 end + h.cierra) at time zone 'America/Argentina/Buenos_Aires' + interval '1 hour' as fin
      from (select v_hoy + n as dia from generate_series(-1, 14) n) d
      join public.horarios h on h.comercio_id = p_comercio and h.dia = extract(dow from d.dia)
      where d.dia not in (select x.fecha from public.dias_cerrados(p_comercio, v_hoy - 1, v_hoy + 14) x)
    ), ahora as (select max(t.fin) as fin from turnos t where t.desde <= now() and t.fin > now())
    select a.fin is not null or v_codigo is not null, greatest(a.fin, v_codigo), (select min(t.desde) from turnos t where t.desde > now())
    from ahora a;
end;
$$;

-- La misma pregunta, corta. Se hace por cada renglón que se lee: la cuenta se
-- hace una sola vez por consulta y la respuesta se guarda hasta que termina.
create function public.equipo_en_horario(p_comercio bigint)
returns boolean
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_ahora timestamp;
  v_clave text := concat_ws(':', auth.uid(), p_comercio);
  v_sabe text := current_setting('vecired.horario', true);
  v_puede boolean;
begin
  if v_sabe = v_clave || ':si' then
    return true;
  elsif v_sabe = v_clave || ':no' then
    return false;
  end if;
  v_ahora := now() at time zone 'America/Argentina/Buenos_Aires';
  v_puede := exists (select 1 from public.seguridad_comercio s where s.comercio_id = p_comercio and not s.horario_equipo)
  or exists (
    select 1 from public.horarios h
    cross join (values (-1), (0), (1)) n (n)
    where h.comercio_id = p_comercio
      and h.dia = extract(dow from v_ahora::date + n.n)
      and v_ahora >= (v_ahora::date + n.n) + h.abre - interval '1 hour'
      and v_ahora < (v_ahora::date + n.n + case when h.cierra > h.abre then 0 else 1 end) + h.cierra + interval '1 hour'
      and not exists (select 1 from public.dias_cerrados(p_comercio, v_ahora::date + n.n, v_ahora::date + n.n))
  )
  or not exists (select 1 from public.horarios h where h.comercio_id = p_comercio)
  or exists (select 1 from public.codigos_ingreso c where c.usado_por = (select auth.uid()) and c.comercio_id = p_comercio and c.hasta > now());
  perform set_config('vecired.horario', v_clave || case when v_puede then ':si' else ':no' end, true);
  return v_puede;
end;
$$;

-- puede_en, igual que siempre, pero el equipo además tiene que estar en horario.
create or replace function public.puede_en(p_comercio bigint, p_permiso text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select exists (select 1 from public.comercios c where c.id = p_comercio and c.dueno_id = (select auth.uid()))
    or case when exists (
      select 1
      from public.comercio_miembros m
      join public.comercios c on c.id = m.comercio_id
      where m.comercio_id = p_comercio
        and m.usuario_id = (select auth.uid())
        and c.dado_de_baja_en is null
        and (
          p_permiso = 'vender'
          or (p_permiso = 'productos' and (m.rol = 'encargado' or 'productos' = any (m.permisos)))
          or (p_permiso in ('numeros', 'comercio') and p_permiso = any (m.permisos))
        )
    ) then public.equipo_en_horario(p_comercio) else false end;
$$;

-- Los comercios donde trabaja quien pregunta, y si ahora puede entrar.
create function public.mis_ingresos()
returns table (comercio_id bigint, nombre text, direccion text, puede boolean, hasta timestamptz, abre timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  select c.id, c.nombre, c.direccion, i.puede, i.hasta, i.abre
  from public.comercio_miembros m
  join public.comercios c on c.id = m.comercio_id and c.dado_de_baja_en is null
  cross join lateral public.ingreso_del_equipo(c.id, m.usuario_id) i
  where m.usuario_id = (select auth.uid()) and c.dueno_id <> m.usuario_id
  order by m.id;
$$;

-- ¿Está prendido? Lo pregunta el dueño, en Equipo.
create function public.horario_del_equipo(p_comercio bigint)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select case when public.es_dueno(p_comercio) then coalesce((select s.horario_equipo from public.seguridad_comercio s where s.comercio_id = p_comercio), true) end;
$$;

create function public.fijar_horario_equipo(p_comercio bigint, p_activo boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.es_dueno(p_comercio) then
    raise exception 'Solo el dueño puede cambiar el horario del equipo';
  end if;
  insert into public.seguridad_comercio (comercio_id, horario_equipo) values (p_comercio, coalesce(p_activo, true))
  on conflict (comercio_id) do update set horario_equipo = excluded.horario_equipo;
  insert into public.registro_cambios (comercio_id, accion, detalle)
  values (p_comercio, 'ingreso', case when coalesce(p_activo, true) then 'El equipo entra solo en el horario del local' else 'El equipo puede entrar a cualquier hora' end);
end;
$$;

-- Un código nuevo de 6 números, de un solo uso. Devuelve el código: no se vuelve a ver.
create function public.crear_codigo_ingreso(p_comercio bigint, p_horas integer)
returns text
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_codigo text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 1000000)::text, 6, '0');
begin
  if not public.es_dueno(p_comercio) then
    raise exception 'Solo el dueño puede dar códigos de ingreso';
  end if;
  if p_horas is null or p_horas not between 1 and 12 then
    raise exception 'Elegí por cuántas horas: de 1 a 12';
  end if;
  if (select count(*) from public.codigos_ingreso c where c.comercio_id = p_comercio and c.usado_en is null and c.vence_en > now()) >= 10 then
    raise exception 'Ya hay 10 códigos sin usar: borrá alguno';
  end if;
  insert into public.codigos_ingreso (comercio_id, hash, horas) values (p_comercio, extensions.crypt(v_codigo, extensions.gen_salt('bf')), p_horas);
  insert into public.registro_cambios (comercio_id, accion, detalle)
  values (p_comercio, 'ingreso', format('Creó un código para entrar fuera de hora por %s', case p_horas when 1 then '1 hora' else p_horas || ' horas' end));
  return v_codigo;
end;
$$;

-- Borrar un código sin usar, o cortarle el ingreso a quien ya lo usó.
create function public.cancelar_ingreso(p_id bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v public.codigos_ingreso;
begin
  select * into v from public.codigos_ingreso where id = p_id for update;
  if not found or not public.es_dueno(v.comercio_id) then
    raise exception 'Código no encontrado';
  end if;
  if v.usado_en is null then
    delete from public.codigos_ingreso where id = v.id;
  else
    update public.codigos_ingreso set hasta = least(hasta, now()) where id = v.id;
  end if;
  insert into public.registro_cambios (comercio_id, accion, detalle)
  values (v.comercio_id, 'ingreso', case when v.usado_en is null then 'Borró un código de ingreso sin usar' else 'Cortó un ingreso fuera de hora' end);
end;
$$;

-- Quien es del equipo pone el código. Devuelve hasta cuándo puede entrar
-- (vacío: el código no es correcto). No usa puede_en: justamente está fuera de hora.
create function public.entrar_fuera_de_hora(p_comercio bigint, p_codigo text)
returns timestamptz
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_yo uuid := (select auth.uid());
  v public.codigos_ingreso;
begin
  if not exists (
    select 1 from public.comercio_miembros m join public.comercios c on c.id = m.comercio_id
    where m.comercio_id = p_comercio and m.usuario_id = v_yo and c.dado_de_baja_en is null) then
    raise exception 'No sos parte del equipo de este comercio';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('ingreso:' || p_comercio || ':' || v_yo, 0)); -- de a un intento por vez
  if (select count(*) from public.registro_cambios r
      where r.comercio_id = p_comercio and r.usuario_id = v_yo and r.accion = 'ingreso_incorrecto' and r.creado_en > now() - interval '10 minutes') >= 5 then
    raise exception 'Pusiste 5 veces un código incorrecto. Esperá 10 minutos y probá de nuevo';
  end if;
  select * into v from public.codigos_ingreso c
  where c.comercio_id = p_comercio and c.usado_en is null and c.vence_en > now() and c.hash = extensions.crypt(coalesce(p_codigo, ''), c.hash)
  limit 1 for update;
  if not found then
    insert into public.registro_cambios (comercio_id, usuario_id, accion, detalle)
    values (p_comercio, v_yo, 'ingreso_incorrecto', 'Quiso entrar fuera de hora con un código incorrecto');
    return null;
  end if;
  update public.codigos_ingreso set usado_por = v_yo, usado_en = now(), hasta = now() + make_interval(hours => horas) where id = v.id returning * into v;
  insert into public.registro_cambios (comercio_id, usuario_id, accion, detalle)
  values (p_comercio, v_yo, 'ingreso', format('Entró fuera de hora con un código, hasta las %s', to_char(v.hasta at time zone 'America/Argentina/Buenos_Aires', 'HH24:MI')));
  return v.hasta;
end;
$$;

revoke all on function public.ingreso_del_equipo(bigint, uuid) from public, anon, authenticated;
revoke all on function public.equipo_en_horario(bigint) from public, anon, authenticated;
revoke all on function public.mis_ingresos() from public, anon;
revoke all on function public.horario_del_equipo(bigint) from public, anon;
grant execute on function public.horario_del_equipo(bigint) to authenticated;
revoke all on function public.fijar_horario_equipo(bigint, boolean) from public, anon;
revoke all on function public.crear_codigo_ingreso(bigint, integer) from public, anon;
revoke all on function public.cancelar_ingreso(bigint) from public, anon;
revoke all on function public.entrar_fuera_de_hora(bigint, text) from public, anon;
grant execute on function public.mis_ingresos() to authenticated;
grant execute on function public.fijar_horario_equipo(bigint, boolean) to authenticated;
grant execute on function public.crear_codigo_ingreso(bigint, integer) to authenticated;
grant execute on function public.cancelar_ingreso(bigint) to authenticated;
grant execute on function public.entrar_fuera_de_hora(bigint, text) to authenticated;
