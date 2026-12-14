-- Mercado Pago (2026-12-14): cada comercio conecta su propia cuenta y cobra
-- con QR en el mostrador. La plata le entra directo a él.
--
-- 1. mp_cuentas: la conexión de cada comercio (los permisos que dio a VeciRed).
--    Las claves van cifradas y NADIE las lee desde el navegador: no hay reglas
--    de lectura, solo el servidor (con la clave secreta) entra a esta tabla.
-- 2. mp_cobros: cada cobro que se mandó a Mercado Pago (un QR con un monto),
--    con lo que se estaba vendiendo, para registrar la venta cuando se paga.
--    El panel lo puede leer; crearlo y cambiarlo, solo el servidor.

-- ---------------------------------------------------------------------
-- 1. Cuentas conectadas
-- ---------------------------------------------------------------------
create table public.mp_cuentas (
  comercio_id bigint primary key references public.comercios (id) on delete cascade,
  mp_usuario bigint not null, -- el número de usuario de Mercado Pago del comercio
  token_cifrado text not null, -- clave de acceso (vence a los 180 días)
  refresco_cifrado text, -- para renovarla sin que el comercio vuelva a conectar
  vence_en timestamptz not null,
  sucursal_id text, -- la sucursal (store) que se creó en su cuenta
  caja_externa text, -- la caja (POS) donde se generan los QR: su external_id
  conectada_en timestamptz not null default now(),
  conectada_por uuid references auth.users (id) on delete set null
);
create index on public.mp_cuentas (conectada_por);
alter table public.mp_cuentas enable row level security;
revoke all on public.mp_cuentas from anon, authenticated;

-- Lo que el panel sí puede saber: si está conectada, con qué usuario y desde cuándo.
create function public.mp_conexion(p_comercio bigint)
returns table (conectada boolean, mp_usuario bigint, conectada_en timestamptz)
language sql stable security definer set search_path = ''
as $$
  select true, c.mp_usuario, c.conectada_en
  from public.mp_cuentas c
  where c.comercio_id = p_comercio and public.puede_en(p_comercio, 'vender');
$$;
revoke execute on function public.mp_conexion(bigint) from public, anon;
grant execute on function public.mp_conexion(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 2. Cobros
-- ---------------------------------------------------------------------
create table public.mp_cobros (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  referencia text not null unique check (referencia ~ '^[A-Za-z0-9_-]{1,64}$'), -- external_reference
  orden_id text unique, -- la orden de Mercado Pago (ORD…)
  tipo text not null default 'qr' check (tipo in ('qr', 'point', 'online')),
  monto numeric(12, 2) not null check (monto > 0),
  estado text not null default 'creado' check (estado in ('creado', 'pagado', 'cancelado', 'vencido', 'rechazado', 'devuelto')),
  detalle jsonb not null default '{}', -- los productos y el cliente, para registrar la venta al pagarse
  venta_id bigint references public.ventas (id) on delete set null,
  tomado_en timestamptz, -- se está registrando la venta (para no registrarla dos veces)
  pago_id text,
  medio text, -- con qué pagó (dinero en cuenta, débito, crédito…), según Mercado Pago
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  pagado_en timestamptz
);
create index on public.mp_cobros (comercio_id, creado_en desc);
create index on public.mp_cobros (venta_id);
create index on public.mp_cobros (autor_id);
alter table public.mp_cobros enable row level security;
create policy "cobros mp: ver" on public.mp_cobros for select to authenticated using (public.puede_en(comercio_id, 'vender'));
revoke all on public.mp_cobros from anon;
-- Solo leer (sin esto, también podrían vaciarla con truncate, que las reglas no frenan).
revoke all on public.mp_cobros from authenticated;
grant select on public.mp_cobros to authenticated;
