-- Factura electrónica de ARCA (2026-12-18). Cada comercio delega en VeciRed
-- su facturación desde la página de ARCA y VeciRed pide el CAE a su nombre.
-- Por ahora: Factura C y Nota de crédito C (monotributistas y exentos).
--
-- 1. arca_accesos: el permiso de acceso de VeciRed al servicio de facturas
--    (dura 12 h). Solo el servidor.
-- 2. arca_datos: los datos fiscales de cada comercio para facturar (CUIT,
--    razón social, punto de venta…). El panel los lee; los guarda el servidor
--    después de controlar que quien los cambia puede.
-- 3. facturas: cada comprobante pedido a ARCA, con su CAE. El panel las lee;
--    crearlas y cambiarlas, solo el servidor.

-- ---------------------------------------------------------------------
-- 1. Permiso de acceso
-- ---------------------------------------------------------------------
create table public.arca_accesos (
  entorno text primary key check (entorno in ('homologacion', 'produccion')),
  token text not null,
  sign text not null,
  vence timestamptz not null
);
alter table public.arca_accesos enable row level security;
revoke all on public.arca_accesos from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Datos fiscales de cada comercio
-- ---------------------------------------------------------------------
create table public.arca_datos (
  comercio_id bigint primary key references public.comercios (id) on delete cascade,
  cuit text not null check (cuit ~ '^[0-9]{11}$'),
  razon_social text not null check (length(razon_social) between 2 and 120),
  domicilio text not null check (length(domicilio) between 3 and 160),
  condicion text not null default 'monotributo' check (condicion in ('monotributo', 'exento')),
  punto_venta int not null check (punto_venta between 1 and 99998),
  inicio_actividades date,
  ingresos_brutos text check (length(ingresos_brutos) <= 30),
  -- Cuándo se probó que la delegación anda (se vuelve a probar si cambian el
  -- CUIT o el punto de venta). Sin probar, no se factura.
  probada_en timestamptz,
  entorno text not null default 'homologacion' check (entorno in ('homologacion', 'produccion')),
  actualizado_en timestamptz not null default now(),
  actualizado_por uuid references auth.users (id) on delete set null
);
create index on public.arca_datos (actualizado_por);
alter table public.arca_datos enable row level security;
create policy "datos arca: ver" on public.arca_datos for select to authenticated using (public.puede_en(comercio_id, 'vender'));
revoke all on public.arca_datos from anon, authenticated;
grant select on public.arca_datos to authenticated;

-- ---------------------------------------------------------------------
-- 3. Facturas
-- ---------------------------------------------------------------------
create table public.facturas (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  venta_id bigint references public.ventas (id) on delete set null,
  devolucion_id bigint references public.devoluciones (id) on delete set null,
  asociada_id bigint references public.facturas (id) on delete set null, -- la factura que anula una nota de crédito
  tipo int not null check (tipo in (11, 12, 13)), -- Factura C, Nota de débito C, Nota de crédito C
  punto_venta int not null,
  numero int, -- se pone al pedir el CAE
  fecha date not null,
  total numeric(12, 2) not null check (total > 0),
  doc_tipo int not null default 99 check (doc_tipo in (80, 86, 96, 99)),
  doc_nro text not null default '0' check (doc_nro ~ '^[0-9]{1,11}$'),
  condicion_receptor int not null default 5,
  receptor_nombre text check (length(receptor_nombre) <= 120),
  cuit_emisor text not null,
  estado text not null default 'pendiente' check (estado in ('pendiente', 'emitida', 'rechazada')),
  cae text,
  cae_vence date,
  error text,
  entorno text not null check (entorno in ('homologacion', 'produccion')),
  autor_id uuid references auth.users (id) on delete set null,
  creada_en timestamptz not null default now(),
  emitida_en timestamptz
);
create index on public.facturas (comercio_id, creada_en desc);
create index on public.facturas (venta_id);
create index on public.facturas (devolucion_id);
create index on public.facturas (asociada_id);
create index on public.facturas (autor_id);
-- Un número de ARCA no se repite.
create unique index facturas_numero_unico on public.facturas (cuit_emisor, punto_venta, tipo, numero, entorno) where numero is not null and estado <> 'rechazada';
-- Una venta se factura una sola vez (y una devolución, una sola nota).
create unique index facturas_una_por_venta on public.facturas (venta_id) where tipo = 11 and estado <> 'rechazada';
create unique index facturas_una_por_devolucion on public.facturas (devolucion_id) where tipo = 13 and estado <> 'rechazada';
-- Y una venta anulada, una sola nota de crédito por el total.
create unique index facturas_una_anulacion on public.facturas (asociada_id) where tipo = 13 and devolucion_id is null and estado <> 'rechazada';
alter table public.facturas enable row level security;
create policy "facturas: ver" on public.facturas for select to authenticated using (public.puede_en(comercio_id, 'vender'));
revoke all on public.facturas from anon, authenticated;
grant select on public.facturas to authenticated;
