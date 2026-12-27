-- Cuánto gané este mes: lo vendido menos lo que costó y los gastos.

-- Los gastos que no salieron de la caja (alquiler, sueldos, luz…), por mes.
create table public.gastos_mes (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  mes date not null check (extract(day from mes) = 1 and mes between '2020-01-01' and '2100-01-01'),
  concepto text not null check (length(trim(concepto)) between 1 and 60),
  monto numeric(12, 2) not null check (monto > 0),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now()
);
create index on public.gastos_mes (comercio_id, mes);
create index on public.gastos_mes (autor_id) where autor_id is not null;
alter table public.gastos_mes enable row level security;
create policy "gastos_mes: ver" on public.gastos_mes for select to authenticated using (public.puede_en(comercio_id, 'numeros'));
create policy "gastos_mes: cargar" on public.gastos_mes for insert to authenticated with check (public.puede_en(comercio_id, 'numeros') and autor_id = (select auth.uid()));
create policy "gastos_mes: cambiar" on public.gastos_mes for update to authenticated using (public.puede_en(comercio_id, 'numeros')) with check (public.puede_en(comercio_id, 'numeros'));
create policy "gastos_mes: borrar" on public.gastos_mes for delete to authenticated using (public.puede_en(comercio_id, 'numeros'));
revoke all on public.gastos_mes from anon, authenticated;
grant select, insert, delete, update (concepto, monto) on public.gastos_mes to authenticated;

-- Un gasto de la caja que fue para comprar mercadería no se resta de la
-- ganancia: esa plata ya se cuenta como costo de lo que se vende.
alter table public.caja_movimientos add column es_mercaderia boolean not null default false;
create policy "caja: marcar mercadería" on public.caja_movimientos for update to authenticated
  using (public.puede_en(comercio_id, 'numeros') and tipo = 'gasto') with check (public.puede_en(comercio_id, 'numeros') and tipo = 'gasto');
grant update (es_mercaderia) on public.caja_movimientos to authenticated;

-- Los pagos a proveedores quedan marcados solos.
create function public.marcar_pago_mercaderia()
returns trigger language plpgsql security definer set search_path to ''
as $$
begin
  update public.caja_movimientos set es_mercaderia = true where id = new.caja_id;
  return new;
end;
$$;
revoke all on function public.marcar_pago_mercaderia() from public, anon, authenticated;
create trigger marcar_pago_mercaderia after insert on public.proveedor_cuenta
  for each row when (new.caja_id is not null) execute function public.marcar_pago_mercaderia();
update public.caja_movimientos set es_mercaderia = true where id in (select caja_id from public.proveedor_cuenta where caja_id is not null);

-- Lo que costaba cada producto en un mes que ya pasó: la última compra hasta
-- ese momento (si no hay, el costo de hoy). Así un mes viejo no se calcula con
-- los precios de ahora. Lo que se prepara con receta va con el costo de hoy.
create function public.costos_al(p_comercio bigint, p_hasta timestamptz)
returns table (producto_id bigint, costo_unitario numeric)
language sql stable security definer set search_path to ''
as $$
  with de_entonces as (
    select distinct on (ci.producto_id) ci.producto_id, ci.costo_unitario
    from public.compra_items ci
    join public.compras c on c.id = ci.compra_id
    where c.comercio_id = p_comercio and p_hasta <= now() and c.creada_en < p_hasta
      and ci.producto_id is not null and ci.costo_unitario > 0 and public.puede_leer(p_comercio, 'productos')
      and not exists (select 1 from public.recetas r where r.producto_id = ci.producto_id)
    order by ci.producto_id, c.creada_en desc, ci.id desc
  )
  select e.producto_id, e.costo_unitario from de_entonces e
  union all
  select u.producto_id, u.costo_unitario from public.ultimos_costos(p_comercio) u
  where not exists (select 1 from de_entonces e where e.producto_id = u.producto_id);
$$;
revoke all on function public.costos_al(bigint, timestamptz) from public, anon;
grant execute on function public.costos_al(bigint, timestamptz) to authenticated;

update public.gestion_comercio set funciones = funciones || 'ganancia_mes'::text where not ('ganancia_mes' = any (funciones));
