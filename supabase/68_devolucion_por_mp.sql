-- Devolver productos sueltos de una venta cobrada con Mercado Pago (2026-12-23).
--
-- Al devolver una parte de la venta por el mismo medio con que se pagó, la
-- plata sale de la cuenta de Mercado Pago del comercio. La devolución queda
-- anotada como 'pendiente' en el mismo momento en que se registra (así no se
-- pierde si se corta en el medio) y el servidor la completa con Mercado Pago.
-- Con otro medio (efectivo, transferencia…) no cambia nada.

alter table public.devoluciones
  add column mp_estado text check (mp_estado in ('pendiente', 'devuelta', 'aparte')), -- null: no es por Mercado Pago
  add column mp_monto numeric(12, 2) check (mp_monto > 0), -- lo que se devuelve por ahí
  add column mp_reembolso text unique; -- el número de la devolución en Mercado Pago
create index devoluciones_mp_pendientes on public.devoluciones (comercio_id) where mp_estado = 'pendiente';

-- devolver_venta anota la devolución en 0 y al final le pone el total: ahí se
-- decide si va por Mercado Pago y cuánto (nunca más de lo que queda por
-- devolver de ese cobro). La venta ya está bloqueada: no hay dos a la vez.
create function public.devolucion_por_mp()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_cobrado numeric;
  v_monto numeric;
begin
  select c.monto into v_cobrado
  from public.mp_cobros c join public.ventas v on v.id = c.venta_id
  where c.venta_id = new.venta_id and c.estado = 'pagado' and c.orden_id is not null and v.medio_pago = new.medio_pago
  limit 1;
  if v_cobrado is null then
    return new;
  end if;
  v_monto := least(new.total, v_cobrado - coalesce((
    select sum(d.mp_monto) from public.devoluciones d
    where d.venta_id = new.venta_id and d.id <> new.id and d.mp_estado in ('pendiente', 'devuelta')), 0));
  if v_monto > 0 then
    new.mp_estado := 'pendiente';
    new.mp_monto := v_monto;
  end if;
  return new;
end;
$$;
revoke execute on function public.devolucion_por_mp() from public, anon, authenticated;
create trigger devoluciones_por_mp before update of total on public.devoluciones
  for each row when (old.total = 0 and new.total > 0 and new.mp_estado is null)
  execute function public.devolucion_por_mp();
