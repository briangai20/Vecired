-- Facturas A y B (2026-12-28), para comercios responsables inscriptos, y
-- factura de las reservas retiradas (de cualquier comercio).
--
-- 1. productos.iva: la alícuota de cada producto. Sin poner, vale la del
--    comercio (arca_datos.iva_defecto).
-- 2. arca_datos: condición "responsable_inscripto" y la alícuota de siempre.
-- 3. facturas: tipos A y B con sus notas, el IVA discriminado, los renglones
--    tal como se facturaron, el domicilio del cliente (obligatorio en la A) y
--    las reservas que cubre.
-- 4. factura_reservas: una reserva se factura una sola vez.

-- ---------------------------------------------------------------------
-- 1. IVA de cada producto
-- ---------------------------------------------------------------------
alter table public.productos add column iva text check (iva in ('21', '10.5', '27', '5', '2.5', '0', 'exento'));

-- La copia a otra sucursal lleva también el IVA.
do $$
declare
  v text := pg_get_functiondef('public.copiar_producto(bigint, public.productos)'::regprocedure);
  n text;
begin
  n := replace(replace(v, 'stock_maximo, color, unidad)', 'stock_maximo, color, unidad, iva)'), 'p_producto.color, p_producto.unidad)', 'p_producto.color, p_producto.unidad, p_producto.iva)');
  if n not like '%unidad, iva)%' or n not like '%p_producto.iva)%' then
    raise exception 'copiar_producto cambió: revisar la migración 85';
  end if;
  execute n;
end;
$$;

-- ---------------------------------------------------------------------
-- 2. Datos fiscales
-- ---------------------------------------------------------------------
alter table public.arca_datos
  drop constraint arca_datos_condicion_check,
  add constraint arca_datos_condicion_check check (condicion in ('monotributo', 'exento', 'responsable_inscripto')),
  add column iva_defecto text not null default '21' check (iva_defecto in ('21', '10.5', '27', '5', '2.5', '0', 'exento'));

-- ---------------------------------------------------------------------
-- 3. Facturas
-- ---------------------------------------------------------------------
alter table public.facturas
  drop constraint facturas_tipo_check,
  add constraint facturas_tipo_check check (tipo in (1, 2, 3, 6, 7, 8, 11, 12, 13)),
  add column condicion_emisor text check (condicion_emisor in ('monotributo', 'exento', 'responsable_inscripto')),
  add column receptor_domicilio text check (length(receptor_domicilio) <= 160),
  add column neto numeric(12, 2) check (neto >= 0), -- gravado, sin IVA
  add column iva numeric(12, 2) check (iva >= 0),
  add column exento numeric(12, 2) check (exento >= 0),
  add column alicuotas jsonb, -- [{alicuota, base, iva}], solo en A y B
  add column renglones jsonb, -- [{item, nombre, cantidad, unidad, precio, importe, iva}]
  add column reservas bigint[] check (cardinality(reservas) between 1 and 100),
  -- En A y B el IVA va siempre y tiene que cerrar justo con el total.
  add constraint facturas_iva_cierra check (
    (tipo > 10 and neto is null and iva is null and exento is null)
    or (tipo < 10 and neto is not null and iva is not null and exento is not null and alicuotas is not null and neto + iva + exento = total)
  ),
  add constraint facturas_a_con_datos check (tipo not in (1, 2, 3) or (doc_tipo = 80 and receptor_nombre is not null and receptor_domicilio is not null));

-- Una venta se factura una sola vez (y una devolución, una sola nota), sea cual sea la letra.
drop index public.facturas_una_por_venta;
drop index public.facturas_una_por_devolucion;
drop index public.facturas_una_anulacion;
create unique index facturas_una_por_venta on public.facturas (venta_id) where tipo in (1, 6, 11) and estado <> 'rechazada';
create unique index facturas_una_por_devolucion on public.facturas (devolucion_id) where tipo in (3, 8, 13) and estado <> 'rechazada';
create unique index facturas_una_anulacion on public.facturas (asociada_id) where tipo in (3, 8, 13) and devolucion_id is null and estado <> 'rechazada';
create index facturas_reservas on public.facturas using gin (reservas) where reservas is not null;

-- ---------------------------------------------------------------------
-- 4. Una reserva, una factura
-- ---------------------------------------------------------------------
create table public.factura_reservas (
  reserva_id bigint primary key references public.reservas (id) on delete cascade,
  factura_id bigint not null references public.facturas (id) on delete cascade
);
create index on public.factura_reservas (factura_id);
alter table public.factura_reservas enable row level security;
revoke all on public.factura_reservas from anon, authenticated;

-- Al crear la factura se toman sus reservas (si otra ya las tiene, falla
-- entera); si ARCA la rechaza, quedan libres para facturarlas de nuevo.
create function public.tomar_reservas_factura() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tipo not in (1, 6, 11) or new.reservas is null then
    return null;
  end if;
  if tg_op = 'INSERT' then
    if exists (select 1 from unnest(new.reservas) x left join public.reservas r on r.id = x where r.id is null or r.comercio_id <> new.comercio_id or r.estado <> 'retirada') then
      raise exception 'Solo se facturan reservas retiradas de este comercio';
    end if;
    insert into public.factura_reservas (reserva_id, factura_id) select distinct x, new.id from unnest(new.reservas) x;
  elsif new.estado = 'rechazada' then
    delete from public.factura_reservas where factura_id = new.id;
  end if;
  return null;
end;
$$;
revoke all on function public.tomar_reservas_factura() from public, anon, authenticated;
create trigger tomar_reservas after insert or update of estado on public.facturas for each row execute function public.tomar_reservas_factura();
