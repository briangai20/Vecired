-- Cuánto les debo a mis proveedores: lo que se compró a pagar, las deudas de
-- antes que se anotan a mano y los pagos (enteros o en partes).

-- ¿Esta compra quedó a pagar? En cuenta corriente, o con fecha de pago (un
-- cheque o una transferencia para más adelante). Lo de contado ya está pagado.
create function public.compra_a_pagar(p_pago text, p_vence date)
returns boolean language sql immutable set search_path to ''
as $$
  select coalesce(p_pago = 'cuenta_corriente' or (p_vence is not null and coalesce(p_pago, '') <> 'contado'), false);
$$;
revoke all on function public.compra_a_pagar(text, date) from public, anon, authenticated;

create table public.proveedor_cuenta (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  proveedor_id bigint references public.proveedores (id) on delete set null,
  tipo text not null check (tipo in ('pago', 'deuda')),
  monto numeric(12, 2) not null check (monto > 0),
  -- De un pago: con qué, qué compra o deuda paga (null: la que vence primero)
  -- y el gasto que se anotó en la caja.
  medio_pago text check (medio_pago in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'cheque', 'otro')),
  compra_id bigint references public.compras (id) on delete set null,
  deuda_id bigint references public.proveedor_cuenta (id) on delete set null,
  caja_id bigint references public.caja_movimientos (id) on delete set null,
  vence date, -- de una deuda
  nota text check (length(nota) <= 120),
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  check ((tipo = 'pago') = (medio_pago is not null))
);
create index on public.proveedor_cuenta (comercio_id, creado_en desc);
create index on public.proveedor_cuenta (proveedor_id) where proveedor_id is not null;
create index on public.proveedor_cuenta (compra_id) where compra_id is not null;
create index on public.proveedor_cuenta (deuda_id) where deuda_id is not null;
create index on public.proveedor_cuenta (caja_id) where caja_id is not null;
create index on public.proveedor_cuenta (autor_id) where autor_id is not null;
alter table public.proveedor_cuenta enable row level security;
create policy "proveedor_cuenta: ver" on public.proveedor_cuenta for select to authenticated using (public.puede_en(comercio_id, 'productos'));
-- Solo se escribe con las funciones de abajo.
revoke all on public.proveedor_cuenta from anon, authenticated;
grant select on public.proveedor_cuenta to authenticated;

-- Lo que se le debe a un proveedor (null: compras sin proveedor).
create function public.saldo_proveedor(p_comercio bigint, p_proveedor bigint)
returns numeric language sql stable security definer set search_path to ''
as $$
  select coalesce((select sum(coalesce(c.total_factura, c.total)) from public.compras c
      where c.comercio_id = p_comercio and c.proveedor_id is not distinct from p_proveedor and public.compra_a_pagar(c.pago, c.vence_pago)), 0)
    + coalesce((select sum(case when m.tipo = 'deuda' then m.monto else -m.monto end) from public.proveedor_cuenta m
      where m.comercio_id = p_comercio and m.proveedor_id is not distinct from p_proveedor), 0);
$$;
revoke all on function public.saldo_proveedor(bigint, bigint) from public, anon, authenticated;

create function public.pagar_proveedor(p_comercio bigint, p_proveedor bigint, p_monto numeric, p_medio text, p_caja boolean default false,
  p_compra bigint default null, p_deuda bigint default null, p_nota text default null)
returns numeric language plpgsql security definer set search_path to ''
as $$
declare
  v_nombre text := 'compras sin proveedor';
  v_saldo numeric;
  v_caja bigint;
begin
  if not public.puede_en(p_comercio, 'productos') or not public.usa_funcion(p_comercio, 'deudas') then
    raise exception 'No tenés permiso para anotar pagos a proveedores';
  end if;
  p_monto := round(p_monto, 2);
  if p_monto is null or p_monto <= 0 or p_monto >= 1e10 then
    raise exception 'Poné cuánto pagaste';
  end if;
  if p_medio is null or p_medio not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr', 'cheque', 'otro') then
    raise exception 'Elegí cómo pagaste';
  end if;
  if p_proveedor is not null then
    select nombre into v_nombre from public.proveedores where id = p_proveedor and comercio_id = p_comercio;
    if not found then
      raise exception 'El proveedor no es de este comercio';
    end if;
  end if;
  if p_compra is not null and not exists (select 1 from public.compras c where c.id = p_compra and c.comercio_id = p_comercio
      and c.proveedor_id is not distinct from p_proveedor and public.compra_a_pagar(c.pago, c.vence_pago)) then
    raise exception 'Esa compra no está para pagar';
  end if;
  if p_deuda is not null and (p_compra is not null or not exists (select 1 from public.proveedor_cuenta m where m.id = p_deuda and m.comercio_id = p_comercio
      and m.tipo = 'deuda' and m.proveedor_id is not distinct from p_proveedor)) then
    raise exception 'Esa deuda no está para pagar';
  end if;
  -- De a uno: dos pagos juntos no pueden pasarse de lo que se debe.
  perform pg_advisory_xact_lock(hashtextextended('proveedor_cuenta:' || p_comercio, 0));
  v_saldo := public.saldo_proveedor(p_comercio, p_proveedor);
  if p_monto > v_saldo then
    raise exception 'Es más de lo que debés: %', '$ ' || replace(greatest(v_saldo, 0)::text, '.', ',');
  end if;
  if p_caja then
    if p_medio = 'cheque' then
      raise exception 'Un cheque no sale de la caja';
    end if;
    insert into public.caja_movimientos (comercio_id, tipo, monto, medio_pago, concepto, autor_id)
    values (p_comercio, 'gasto', p_monto, p_medio, left('Pago a ' || v_nombre, 120), (select auth.uid())) returning id into v_caja;
  else
    perform public.exigir_codigo(p_comercio, 'retiros', format('Pago a %s de %s (no salió de la caja)', v_nombre, '$' || p_monto));
  end if;
  insert into public.proveedor_cuenta (comercio_id, proveedor_id, tipo, monto, medio_pago, compra_id, deuda_id, caja_id, nota, autor_id)
  values (p_comercio, p_proveedor, 'pago', p_monto, p_medio, p_compra, p_deuda, v_caja, nullif(left(trim(coalesce(p_nota, '')), 120), ''), (select auth.uid()));
  return v_saldo - p_monto;
end;
$$;
revoke all on function public.pagar_proveedor(bigint, bigint, numeric, text, boolean, bigint, bigint, text) from public, anon;
grant execute on function public.pagar_proveedor(bigint, bigint, numeric, text, boolean, bigint, bigint, text) to authenticated;

-- Lo que ya se debía de antes, o algo que no es una compra de mercadería.
create function public.anotar_deuda_proveedor(p_comercio bigint, p_proveedor bigint, p_monto numeric, p_vence date default null, p_nota text default null)
returns void language plpgsql security definer set search_path to ''
as $$
begin
  if not public.puede_en(p_comercio, 'productos') or not public.usa_funcion(p_comercio, 'deudas') then
    raise exception 'No tenés permiso para anotar deudas con proveedores';
  end if;
  p_monto := round(p_monto, 2);
  if p_monto is null or p_monto <= 0 or p_monto >= 1e10 then
    raise exception 'Poné cuánto debés';
  end if;
  if not exists (select 1 from public.proveedores where id = p_proveedor and comercio_id = p_comercio) then
    raise exception 'Elegí el proveedor';
  end if;
  if p_vence < current_date - 3650 or p_vence > current_date + 3650 then
    raise exception 'La fecha de vencimiento no es válida';
  end if;
  insert into public.proveedor_cuenta (comercio_id, proveedor_id, tipo, monto, vence, nota, autor_id)
  values (p_comercio, p_proveedor, 'deuda', p_monto, p_vence, nullif(left(trim(coalesce(p_nota, '')), 120), ''), (select auth.uid()));
end;
$$;
revoke all on function public.anotar_deuda_proveedor(bigint, bigint, numeric, date, text) from public, anon;
grant execute on function public.anotar_deuda_proveedor(bigint, bigint, numeric, date, text) to authenticated;

-- Borrar un pago o una deuda mal anotados. Si el pago estaba en la caja, su
-- gasto también se borra; si esa caja ya se cerró, queda (devuelve true).
create function public.borrar_de_proveedor(p_id bigint)
returns boolean language plpgsql security definer set search_path to ''
as $$
declare
  m public.proveedor_cuenta;
  v_en timestamptz;
  v_nombre text;
begin
  select * into m from public.proveedor_cuenta where id = p_id;
  if not found or not public.puede_en(m.comercio_id, 'productos') then
    raise exception 'No tenés permiso para borrar esto';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('proveedor_cuenta:' || m.comercio_id, 0));
  if m.tipo = 'deuda' and public.saldo_proveedor(m.comercio_id, m.proveedor_id) < m.monto then
    raise exception 'Esa deuda ya tiene pagos: borrá primero los pagos';
  end if;
  select nombre into v_nombre from public.proveedores where id = m.proveedor_id;
  perform public.exigir_codigo(m.comercio_id, 'compras', format('Borró %s de %s (%s)', case m.tipo when 'pago' then 'un pago' else 'una deuda' end, '$' || m.monto, coalesce(v_nombre, 'sin proveedor')));
  delete from public.proveedor_cuenta where id = m.id;
  if m.caja_id is null then
    return false;
  end if;
  select creado_en into v_en from public.caja_movimientos where id = m.caja_id;
  if exists (select 1 from public.caja_cierres c where c.comercio_id = m.comercio_id and c.hasta > v_en) then
    return true;
  end if;
  delete from public.caja_movimientos where id = m.caja_id;
  return false;
end;
$$;
revoke all on function public.borrar_de_proveedor(bigint) from public, anon;
grant execute on function public.borrar_de_proveedor(bigint) to authenticated;

update public.gestion_comercio set funciones = funciones || 'deudas'::text where not ('deudas' = any (funciones));
