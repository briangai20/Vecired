-- Pago online de reservas con retención (2026-12-23). Con tarjeta de crédito,
-- la plata queda retenida en Mercado Pago y se cobra recién cuando el cliente
-- retira y da su código. Si no retira, la retención se cancela.
--
-- 1. El cliente reserva como siempre (se paga en el local). Cuando el comercio
--    aceptó todo, puede pagar online: el precio y el stock ya están firmes.
-- 2. pagos_reserva: cada retención. Solo la escribe el servidor.
-- 3. Con el código correcto, confirmar_retiro contesta 'COBRAR': el servidor
--    cobra en Mercado Pago y recién ahí la reserva queda retirada.
-- 4. Si la reserva se cae, el pago queda "por soltar" y el servidor lo cancela.

create table public.pagos_reserva (
  id bigint generated always as identity primary key,
  clave text not null, -- 'p<pedido>' o 'r<reserva>': lo que se paga junto
  reserva_id bigint references public.reservas (id) on delete set null,
  reservas bigint[] not null,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  comprador_id uuid references auth.users (id) on delete set null,
  referencia text not null unique check (referencia ~ '^[A-Za-z0-9_-]{1,64}$'),
  orden_id text unique,
  monto numeric(12, 2) not null check (monto > 0),
  estado text not null default 'creando'
    check (estado in ('creando', 'retenido', 'cobrando', 'cobrado', 'por_soltar', 'soltado', 'rechazado', 'devuelto')),
  creado_en timestamptz not null default now(),
  retenido_en timestamptz,
  codigo_ok_en timestamptz, -- cuándo el comercio puso el código correcto
  cerrado_en timestamptz,
  nota text
);
-- Una sola retención viva por reserva o pedido.
create unique index pagos_reserva_vivo on public.pagos_reserva (clave) where estado in ('creando', 'retenido', 'cobrando');
create index on public.pagos_reserva (estado) where estado in ('creando', 'retenido', 'cobrando', 'por_soltar');
create index on public.pagos_reserva (reserva_id);
create index on public.pagos_reserva (comercio_id);
create index on public.pagos_reserva (comprador_id);
alter table public.pagos_reserva enable row level security;
create policy "pagos de reservas: ver" on public.pagos_reserva for select to authenticated
  using (comprador_id = (select auth.uid()) or public.puede_en(comercio_id, 'vender'));
revoke all on public.pagos_reserva from anon, authenticated;
grant select on public.pagos_reserva to authenticated;

-- "Pagó online" lo dice solo el servidor: al reservar siempre es en el local.
create function public.reserva_nace_local()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.medio_pago := 'local';
  return new;
end;
$$;
create trigger ab_nace_local before insert on public.reservas for each row execute function public.reserva_nace_local();

-- Total de lo que se paga junto (solo lo aceptado).
create function public.total_aceptado(p_reservas bigint[])
returns numeric language sql stable set search_path = ''
as $$
  select sum(r.precio_unitario * r.cantidad - r.descuento) from public.reservas r where r.id = any (p_reservas) and r.estado = 'aceptada';
$$;

-- ---------------------------------------------------------------------
-- Antes de pedir la retención: revisa que se pueda y la anota
-- ---------------------------------------------------------------------
create function public.preparar_pago_reserva(p_reserva bigint, p_comprador uuid)
returns public.pagos_reserva language plpgsql security definer set search_path = ''
as $$
declare
  r public.reservas;
  g public.pagos_reserva;
  v_ids bigint[];
  v_monto numeric;
  v_clave text;
begin
  select * into r from public.reservas where id = p_reserva;
  if not found or r.comprador_id is distinct from p_comprador then
    raise exception 'Reserva no encontrada';
  end if;
  perform 1 from public.reservas x where x.id = r.id or (r.pedido is not null and x.pedido = r.pedido) order by x.id for update;
  if exists (select 1 from public.reservas x where (x.id = r.id or (r.pedido is not null and x.pedido = r.pedido)) and x.estado in ('pendiente', 'alternativa')) then
    raise exception 'Vas a poder pagar cuando el comercio confirme todo el pedido';
  end if;
  select array_agg(x.id order by x.id) into v_ids from public.reservas x
  where (x.id = r.id or (r.pedido is not null and x.pedido = r.pedido)) and x.estado = 'aceptada';
  if v_ids is null then
    raise exception 'Esta reserva ya no se puede pagar';
  end if;
  if exists (select 1 from public.reservas x where x.id = any (v_ids) and x.precio_unitario is null) then
    raise exception 'Hay un producto sin precio: se paga en el local';
  end if;
  if exists (select 1 from public.reservas x where x.id = any (v_ids) and (x.retiro_hasta is null or x.retiro_hasta <= now())) then
    raise exception 'Se pasó el horario de retiro: elegí otro o pagá en el local';
  end if;
  -- La tarjeta se puede retener 5 días: se deja uno de margen.
  if exists (select 1 from public.reservas x where x.id = any (v_ids) and x.retiro_hasta > now() + interval '4 days') then
    raise exception 'Para pagar online, el retiro tiene que ser dentro de los próximos 4 días';
  end if;
  if not exists (
    select 1 from public.comercios c join public.mp_cuentas m on m.comercio_id = c.id
    where c.id = r.comercio_id and c.aprobado
      and exists (select 1 from public.gestion_comercio g2 where g2.comercio_id = c.id and 'pago_online' = any (g2.funciones))
  ) then
    raise exception 'Este comercio no tiene pago online: se paga en el local';
  end if;
  v_clave := case when r.pedido is not null then 'p' || r.pedido else 'r' || r.id end;
  -- Un intento que quedó colgado no traba para siempre (nunca se llega a cobrar).
  update public.pagos_reserva set estado = 'soltado', cerrado_en = now(), nota = 'Intento sin terminar'
  where clave = v_clave and estado = 'creando' and creado_en < now() - interval '5 minutes';
  if exists (select 1 from public.pagos_reserva where clave = v_clave and estado in ('creando', 'retenido', 'cobrando')) then
    raise exception 'Este pago ya está hecho o en curso';
  end if;
  v_monto := public.total_aceptado(v_ids);
  if v_monto is null or v_monto <= 0 then
    raise exception 'No hay nada para pagar';
  end if;
  insert into public.pagos_reserva (clave, reserva_id, reservas, comercio_id, comprador_id, referencia, monto)
  values (v_clave, v_ids[1], v_ids, r.comercio_id, p_comprador, 'vrr-' || v_ids[1] || '-' || replace(gen_random_uuid()::text, '-', ''), v_monto)
  returning * into g;
  return g;
end;
$$;

-- Mercado Pago retuvo la plata. false: mientras tanto la reserva cambió y hay
-- que soltarla.
create function public.anotar_retencion(p_pago bigint, p_orden text)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  g public.pagos_reserva;
  c public.comercios;
begin
  perform 1 from public.reservas where id = any ((select reservas from public.pagos_reserva where id = p_pago)::bigint[]) order by id for update;
  select * into g from public.pagos_reserva where id = p_pago for update;
  if not found then
    return false;
  end if;
  if g.estado <> 'creando'
     or (select count(*) from public.reservas where id = any (g.reservas) and estado = 'aceptada') <> cardinality(g.reservas)
     or public.total_aceptado(g.reservas) <> g.monto then
    update public.pagos_reserva set orden_id = p_orden, estado = 'por_soltar', nota = 'La reserva cambió mientras se pagaba' where id = g.id;
    return false;
  end if;
  update public.pagos_reserva set orden_id = p_orden, estado = 'retenido', retenido_en = now() where id = g.id;
  update public.reservas set medio_pago = 'online' where id = any (g.reservas);
  select * into c from public.comercios where id = g.comercio_id;
  perform public.notificar(c.dueno_id, '💳 Pagaron una reserva online',
    'La plata está retenida en Mercado Pago. Se cobra cuando el cliente retire y pongas su código de 4 números.',
    '/panel/reservas#reserva-' || g.reservas[1]);
  return true;
end;
$$;

-- ---------------------------------------------------------------------
-- Si la reserva se cae, la retención se suelta
-- ---------------------------------------------------------------------
create function public.cuidar_pago_online()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  g public.pagos_reserva;
begin
  select * into g from public.pagos_reserva where new.id = any (reservas) and estado in ('retenido', 'cobrando', 'cobrado') order by id desc limit 1 for update;
  if new.estado = 'retirada' then
    -- Pagada online solo queda retirada con la plata ya cobrada.
    if g.estado is distinct from 'cobrado' then
      raise exception 'Con pago online hace falta el código del cliente';
    end if;
    return null;
  end if;
  if g.estado = 'cobrando' and auth.uid() is not null then
    raise exception 'El pago se está cobrando. Probá de nuevo en un minuto';
  end if;
  if g.estado in ('retenido', 'cobrando') then
    update public.pagos_reserva set estado = 'por_soltar', nota = 'Reserva ' || new.estado where id = g.id;
    -- Se retiene el total: si cae una parte, lo que queda se paga en el local.
    update public.reservas set medio_pago = 'local' where id = any (g.reservas) and estado = 'aceptada';
  end if;
  return null;
end;
$$;
create trigger cuidar_pago_online after update of estado on public.reservas for each row
  when (new.medio_pago = 'online' and new.estado is distinct from old.estado)
  execute function public.cuidar_pago_online();

-- ---------------------------------------------------------------------
-- Confirmar el retiro: con pago online primero se cobra
-- ---------------------------------------------------------------------
create or replace function public.confirmar_retiro(p_reserva bigint, p_codigo text)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  r public.reservas;
  c public.reserva_codigos;
begin
  select * into r from public.reservas where id = p_reserva for update;
  if not found or not public.puede_en(r.comercio_id, 'vender') then
    return 'Reserva no encontrada';
  end if;
  if r.estado <> 'aceptada' then
    return 'Solo se confirman las reservas aceptadas';
  end if;
  select * into c from public.reserva_codigos where reserva_id = r.id for update;
  if not found then
    return 'Esta reserva no tiene código. Usá "Entregar sin código".';
  end if;
  if c.bloqueado_hasta > now() then
    return 'Demasiados intentos. Probá de nuevo en ' || ceil(extract(epoch from c.bloqueado_hasta - now()) / 60) || ' minutos.';
  end if;
  if regexp_replace(coalesce(p_codigo, ''), '[^0-9]', '', 'g') <> c.codigo then
    update public.reserva_codigos
    set intentos = case when c.intentos + 1 >= 5 then 0 else c.intentos + 1 end,
        bloqueado_hasta = case when c.intentos + 1 >= 5 then now() + interval '15 minutes' else null end
    where reserva_id = r.id;
    return case when c.intentos + 1 >= 5
      then 'Código incorrecto. Por seguridad se bloqueó 15 minutos.'
      else 'El código no coincide. Pedile al cliente el código de 4 números de "Mis reservas".' end;
  end if;
  if r.medio_pago = 'online' then
    update public.pagos_reserva set estado = 'cobrando', codigo_ok_en = coalesce(codigo_ok_en, now())
    where r.id = any (reservas) and estado in ('retenido', 'cobrando');
    if not found then
      return 'No encontramos el pago online de esta reserva. No la entregues todavía y escribinos.';
    end if;
    return 'COBRAR';
  end if;
  update public.reservas set estado = 'retirada', actualizada_en = now()
  where estado = 'aceptada' and (id = r.id or (r.pedido is not null and pedido = r.pedido));
  return null;
end;
$$;

-- Cómo terminó el cobro en Mercado Pago. Si no se pudo cobrar (por ejemplo,
-- venció la retención), la reserva sigue y se paga en el local.
create function public.terminar_cobro(p_pago bigint, p_cobrado boolean, p_nota text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  g public.pagos_reserva;
begin
  perform 1 from public.reservas where id = any ((select reservas from public.pagos_reserva where id = p_pago)::bigint[]) order by id for update;
  select * into g from public.pagos_reserva where id = p_pago for update;
  if not found or g.codigo_ok_en is null or g.estado not in ('cobrando', 'por_soltar') then
    return;
  end if;
  if p_cobrado then
    update public.pagos_reserva set estado = 'cobrado', cerrado_en = now(), nota = null where id = g.id;
    update public.reservas set estado = 'retirada', medio_pago = 'online', actualizada_en = now() where id = any (g.reservas) and estado <> 'retirada';
  else
    update public.pagos_reserva set estado = 'soltado', cerrado_en = now(), nota = left(p_nota, 300) where id = g.id;
    update public.reservas set medio_pago = 'local' where id = any (g.reservas) and estado = 'aceptada';
  end if;
end;
$$;

-- El comercio cobró la retención por su cuenta, sin el código del cliente: ya
-- se le devolvió la plata al cliente (p_devuelto) o hay que verlo a mano.
create function public.anotar_cobro_indebido(p_pago bigint, p_devuelto boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  g public.pagos_reserva;
begin
  perform 1 from public.reservas where id = any ((select reservas from public.pagos_reserva where id = p_pago)::bigint[]) order by id for update;
  select * into g from public.pagos_reserva where id = p_pago for update;
  if not found or g.codigo_ok_en is not null or g.estado not in ('retenido', 'por_soltar') then
    return;
  end if;
  if p_devuelto then
    update public.pagos_reserva set estado = 'devuelto', cerrado_en = now(), nota = 'Cobrado sin código: se devolvió' where id = g.id;
    update public.reservas set medio_pago = 'local' where id = any (g.reservas) and estado = 'aceptada';
    perform public.notificar(g.comprador_id, 'Te devolvimos un pago',
      'El comercio cobró tu reserva antes de que la retires. Pedimos la devolución completa a tu tarjeta.', '/reservas#reserva-' || g.reservas[1]);
  end if;
  if g.nota is distinct from 'Cobrado sin código' then
    perform public.notificar(a.usuario_id, '🚨 Cobro sin código de retiro',
      'El comercio N.º ' || g.comercio_id || ' cobró la reserva ' || g.reservas[1] || ' sin el código. ' ||
      case when p_devuelto then 'Ya se devolvió.' else 'NO se pudo devolver: hay que verlo.' end, '/admin')
    from public.administradores a;
  end if;
  if not p_devuelto then
    update public.pagos_reserva set nota = 'Cobrado sin código' where id = g.id;
  end if;
end;
$$;

revoke execute on function public.reserva_nace_local(), public.cuidar_pago_online(), public.total_aceptado(bigint[]),
  public.preparar_pago_reserva(bigint, uuid), public.anotar_retencion(bigint, text),
  public.terminar_cobro(bigint, boolean, text), public.anotar_cobro_indebido(bigint, boolean) from public, anon, authenticated;
grant execute on function public.preparar_pago_reserva(bigint, uuid), public.anotar_retencion(bigint, text),
  public.terminar_cobro(bigint, boolean, text), public.anotar_cobro_indebido(bigint, boolean) to service_role;

-- Para el cliente: ¿este comercio acepta pago online? (sin mostrar nada de su cuenta)
create function public.acepta_pago_online(p_comercio bigint)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.comercios c join public.mp_cuentas m on m.comercio_id = c.id
    where c.id = p_comercio and c.aprobado
      and exists (select 1 from public.gestion_comercio g2 where g2.comercio_id = c.id and 'pago_online' = any (g2.funciones))
  );
$$;
revoke execute on function public.acepta_pago_online(bigint) from public, anon;
grant execute on function public.acepta_pago_online(bigint) to authenticated;
