-- Turnos por cajero (2026-12-23), opcional en "Mi gestión".
--
-- Cada cajero abre su turno contando la plata que recibe y lo cierra contando
-- la que hay. Cerrar un turno hace un cierre de caja (caja_cierres) con el
-- nombre del cajero: la caja, el resumen de la semana y la planilla siguen
-- igual. La cuenta la hace la base. Hay un solo turno abierto por local.
-- El cajero es un nombre, porque en muchos locales todos usan la misma cuenta;
-- además queda qué cuenta lo abrió y lo cerró.

create table public.turnos_caja (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  cajero text not null check (length(trim(cajero)) between 1 and 40),
  autor_id uuid references auth.users (id) on delete set null,
  abierto_en timestamptz not null default now(),
  fondo numeric not null check (fondo between 0 and 999999999), -- lo que contó al abrir
  fondo_esperado numeric, -- lo que tenía que haber (null: es la primera vez)
  cerrado_en timestamptz,
  cierre_id bigint references public.caja_cierres (id) on delete set null
);
create unique index turnos_caja_abierto on public.turnos_caja (comercio_id) where cerrado_en is null;
create index on public.turnos_caja (comercio_id, abierto_en desc);
create index on public.turnos_caja (cierre_id);
create index on public.turnos_caja (autor_id);

alter table public.turnos_caja enable row level security;
create policy "turnos: ver" on public.turnos_caja for select to authenticated using (public.puede_en(comercio_id, 'numeros'));
revoke all on public.turnos_caja from anon, authenticated;
grant select on public.turnos_caja to authenticated;

-- De quién es el cierre (null: cierre de caja sin turnos).
alter table public.caja_cierres add column cajero text check (length(cajero) <= 40);

-- La cuenta de la caja entre dos momentos: la misma de web/src/lib/panel/caja.ts.
-- Las ventas de antes que se anularon en este lapso cuentan como devolución:
-- la plata salió ahora de la caja.
create function public.cuenta_caja(p_comercio bigint, p_desde timestamptz, p_hasta timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with mov as (
    select v.medio_pago medio, v.total - v.absorbido monto, 'venta' que, v.total, v.absorbido
    from public.ventas v
    where v.comercio_id = p_comercio and v.creada_en >= p_desde and v.creada_en < p_hasta and v.anulada_en is null
    union all
    select v.medio_pago, -(v.total - v.absorbido), 'devuelto', v.total - v.absorbido, 0
    from public.ventas v
    where v.comercio_id = p_comercio and v.creada_en < p_desde and v.anulada_en >= p_desde and v.anulada_en < p_hasta and v.medio_pago <> 'fiado'
    union all
    select coalesce(c.medio_pago, 'efectivo'), -c.monto, 'cobrado', -c.monto, 0
    from public.cuenta_movimientos c
    where c.comercio_id = p_comercio and c.tipo = 'pago' and c.creado_en >= p_desde and c.creado_en < p_hasta
    union all
    select m.medio_pago, case when m.tipo = 'ingreso' then m.monto else -m.monto end,
      case m.tipo when 'ingreso' then 'entradas' when 'absorbido' then 'absorbido' else 'salidas' end, m.monto, 0
    from public.caja_movimientos m
    where m.comercio_id = p_comercio and m.creado_en >= p_desde and m.creado_en < p_hasta
    union all
    select d.medio_pago, -d.total, 'devuelto', d.total, 0
    from public.devoluciones d
    where d.comercio_id = p_comercio and d.medio_pago <> 'cuenta' and d.creada_en >= p_desde and d.creada_en < p_hasta
  )
  select jsonb_build_object(
    'vendido', coalesce(sum(total) filter (where que = 'venta'), 0),
    'ventas', count(*) filter (where que = 'venta'),
    'fiado', coalesce(sum(total) filter (where que = 'venta' and medio = 'fiado'), 0),
    'cobrado', coalesce(sum(total) filter (where que = 'cobrado'), 0),
    'entradas', coalesce(sum(total) filter (where que = 'entradas'), 0),
    'salidas', coalesce(sum(total) filter (where que = 'salidas'), 0),
    'devuelto', coalesce(sum(total) filter (where que = 'devuelto'), 0),
    'absorbido', coalesce(sum(total) filter (where que = 'absorbido'), 0) + coalesce(sum(absorbido), 0),
    'efectivo', coalesce(sum(monto) filter (where medio = 'efectivo'), 0),
    'porMedio', (select coalesce(jsonb_object_agg(x.medio, x.suma), '{}') from (select medio, sum(monto) suma from mov where medio <> 'fiado' group by medio) x)
  )
  from mov;
$$;
revoke execute on function public.cuenta_caja(bigint, timestamptz, timestamptz) from public, anon, authenticated;

-- Lo que necesita el mostrador (también para quien no ve los números): el turno
-- abierto, lo que dejó el anterior y los últimos cajeros. No dice cuánto
-- efectivo tendría que haber: se cuenta primero y se compara al cerrar.
create function public.estado_turno(p_comercio bigint)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select case when public.puede_en(p_comercio, 'vender') then jsonb_build_object(
    'turno', (
      select jsonb_build_object('id', t.id, 'cajero', t.cajero, 'abierto', t.abierto_en, 'fondo', t.fondo,
        'movimientos', (
          select coalesce(jsonb_agg(jsonb_build_object('tipo', m.tipo, 'monto', m.monto, 'concepto', m.concepto) order by m.id desc), '[]')
          from public.caja_movimientos m where m.comercio_id = p_comercio and m.creado_en >= t.abierto_en and m.medio_pago = 'efectivo'))
      from public.turnos_caja t where t.comercio_id = p_comercio and t.cerrado_en is null),
    'deja', (select c.deja_en_caja from public.caja_cierres c where c.comercio_id = p_comercio order by c.hasta desc limit 1),
    'cajeros', (
      select coalesce(jsonb_agg(x.nombre order by x.ultimo desc), '[]')
      from (select (array_agg(t.cajero order by t.abierto_en desc))[1] nombre, max(t.abierto_en) ultimo
            from public.turnos_caja t where t.comercio_id = p_comercio group by lower(trim(t.cajero)) order by 2 desc limit 12) x)
  ) end;
$$;

create function public.abrir_turno(p_comercio bigint, p_cajero text, p_fondo numeric)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cajero text := left(regexp_replace(trim(coalesce(p_cajero, '')), '\s+', ' ', 'g'), 40);
  v_ahora timestamptz;
  v_ultimo public.caja_cierres;
  v_esperado numeric;
  v_id bigint;
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso para abrir un turno en este comercio';
  end if;
  if v_cajero = '' then
    raise exception 'Poné quién abre el turno';
  end if;
  if p_fondo is null or p_fondo < 0 or p_fondo > 999999999 then
    raise exception 'Poné cuánto efectivo hay en la caja';
  end if;
  -- El mismo candado que registrar_venta: no se cruza con una venta.
  perform 1 from public.comercios where id = p_comercio for update;
  if exists (select 1 from public.turnos_caja where comercio_id = p_comercio and cerrado_en is null) then
    raise exception 'Ya hay un turno abierto: actualizá la página';
  end if;
  v_ahora := clock_timestamp();
  select * into v_ultimo from public.caja_cierres where comercio_id = p_comercio order by hasta desc limit 1;
  if found then
    v_esperado := v_ultimo.deja_en_caja + (public.cuenta_caja(p_comercio, v_ultimo.hasta, v_ahora) ->> 'efectivo')::numeric;
  end if;
  insert into public.turnos_caja (comercio_id, cajero, autor_id, abierto_en, fondo, fondo_esperado)
  values (p_comercio, v_cajero, (select auth.uid()), v_ahora, round(p_fondo, 2), v_esperado)
  returning id into v_id;
  perform public.exigir_codigo(p_comercio, 'turno',
    format('Abrió el turno de %s con $%s', v_cajero, round(p_fondo, 2))
    || case when v_esperado is not null and v_esperado <> round(p_fondo, 2) then format(' (tenía que haber $%s)', v_esperado) else '' end);
  return v_id;
end;
$$;

-- Cierra el turno con lo que se contó. Si sigue otro cajero (p_sigue), abre el
-- suyo en el mismo momento con lo que queda en la caja.
create function public.cerrar_turno(p_turno bigint, p_contado numeric, p_deja numeric, p_nota text default null, p_sigue text default null)
returns table (cierre_id bigint, esperado numeric, diferencia numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.turnos_caja;
  v_comercio bigint;
  v_ahora timestamptz;
  c jsonb;
  v_contado numeric := round(p_contado, 2);
  v_deja numeric := round(coalesce(p_deja, 0), 2);
  v_esperado numeric;
  v_cierre bigint;
  v_sigue text := left(regexp_replace(trim(coalesce(p_sigue, '')), '\s+', ' ', 'g'), 40);
begin
  select x.comercio_id into v_comercio from public.turnos_caja x where x.id = p_turno;
  if v_comercio is null or not public.puede_en(v_comercio, 'vender') then
    raise exception 'Turno no encontrado';
  end if;
  perform 1 from public.comercios where id = v_comercio for update;
  select * into t from public.turnos_caja x where x.id = p_turno for update;
  if t.cerrado_en is not null then
    raise exception 'Ese turno ya se cerró: actualizá la página';
  end if;
  if v_contado is null or v_contado < 0 or v_contado > 999999999 then
    raise exception 'Poné cuánto efectivo contaste';
  end if;
  if v_deja < 0 or v_deja > v_contado then
    raise exception 'No podés dejar en la caja más de lo que contaste';
  end if;
  v_ahora := clock_timestamp();
  c := public.cuenta_caja(v_comercio, t.abierto_en, v_ahora);
  v_esperado := t.fondo + (c ->> 'efectivo')::numeric;
  insert into public.caja_cierres (comercio_id, desde, hasta, total_ventas, fondo_inicial, efectivo_esperado, efectivo_contado, deja_en_caja, detalle, nota, autor_id, cajero)
  values (v_comercio, t.abierto_en, v_ahora, (c ->> 'vendido')::numeric, t.fondo, v_esperado, v_contado, v_deja,
    c || jsonb_build_object('apertura', t.fondo_esperado), nullif(left(trim(coalesce(p_nota, '')), 200), ''), (select auth.uid()), t.cajero)
  returning id into v_cierre;
  update public.turnos_caja set cerrado_en = v_ahora, cierre_id = v_cierre where id = t.id;
  if v_sigue <> '' then
    insert into public.turnos_caja (comercio_id, cajero, autor_id, abierto_en, fondo, fondo_esperado)
    values (v_comercio, v_sigue, (select auth.uid()), v_ahora, v_deja, v_deja);
    perform public.exigir_codigo(v_comercio, 'turno', format('%s le pasó la caja a %s con $%s', t.cajero, v_sigue, v_deja));
  end if;
  return query select v_cierre, v_esperado, v_contado - v_esperado;
end;
$$;

-- Plata que entra o sale durante el turno (pagarle a un proveedor, sumar
-- cambio): la puede anotar el cajero aunque no vea los números.
create function public.movimiento_turno(p_comercio bigint, p_tipo text, p_monto numeric, p_concepto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso en este comercio';
  end if;
  if not exists (select 1 from public.turnos_caja where comercio_id = p_comercio and cerrado_en is null) then
    raise exception 'Primero abrí el turno';
  end if;
  if p_tipo is null or p_tipo not in ('gasto', 'retiro', 'ingreso') then
    raise exception 'Elegí si es un gasto, un retiro o un ingreso';
  end if;
  if p_monto is null or p_monto <= 0 or p_monto > 999999999 then
    raise exception 'Poné el monto';
  end if;
  if trim(coalesce(p_concepto, '')) = '' then
    raise exception 'Contá en pocas palabras qué fue';
  end if;
  insert into public.caja_movimientos (comercio_id, tipo, monto, medio_pago, concepto, autor_id)
  values (p_comercio, p_tipo, round(p_monto, 2), 'efectivo', left(trim(p_concepto), 120), (select auth.uid()));
end;
$$;

-- Abrir el cajón sin una venta queda en el registro (y puede pedir código).
create function public.anotar_cajon(p_comercio bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cajero text;
begin
  if not public.puede_en(p_comercio, 'vender') then
    raise exception 'No tenés permiso en este comercio';
  end if;
  select cajero into v_cajero from public.turnos_caja where comercio_id = p_comercio and cerrado_en is null;
  perform public.exigir_codigo(p_comercio, 'cajon', 'Abrió el cajón sin una venta' || coalesce(' (turno de ' || v_cajero || ')', ''));
end;
$$;

revoke execute on function public.estado_turno(bigint) from public, anon;
revoke execute on function public.abrir_turno(bigint, text, numeric) from public, anon;
revoke execute on function public.cerrar_turno(bigint, numeric, numeric, text, text) from public, anon;
revoke execute on function public.movimiento_turno(bigint, text, numeric, text) from public, anon;
revoke execute on function public.anotar_cajon(bigint) from public, anon;
grant execute on function public.estado_turno(bigint) to authenticated;
grant execute on function public.abrir_turno(bigint, text, numeric) to authenticated;
grant execute on function public.cerrar_turno(bigint, numeric, numeric, text, text) to authenticated;
grant execute on function public.movimiento_turno(bigint, text, numeric, text) to authenticated;
grant execute on function public.anotar_cajon(bigint) to authenticated;

-- El registro dice de quién era el turno que se cerró.
create or replace function public.controlar_cierre()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_codigo(new.comercio_id, 'cierre',
    format('Cerró %s: esperado %s, contado %s', coalesce('el turno de ' || new.cajero, 'la caja'), '$' || new.efectivo_esperado, '$' || new.efectivo_contado));
  return new;
end;
$$;
