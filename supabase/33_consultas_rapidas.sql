-- Consultas más rápidas para el panel (2026-12-04).
--
-- 1. Índices que faltaban en claves foráneas que el panel sí usa.
-- 2. Funciones que hacen las cuentas en la base y devuelven solo el resultado,
--    en vez de traer miles de filas al servidor para sumarlas allá. Revisan el
--    permiso una sola vez (con puede_en, como las reglas de cada tabla) en vez
--    de fila por fila. Si no hay permiso devuelven vacío, igual que las reglas.
--    El aviso de los lunes las llama con la clave de administrador
--    (service_role), que no tiene usuario: por eso se acepta ese rol.
--
-- Las cuentas son las mismas que hacía la app (web/src/lib/panel/*.ts); se
-- compararon con los datos reales antes de usarlas.

-- ---------------------------------------------------------------------
-- 1. Índices
-- ---------------------------------------------------------------------
create index if not exists ventas_cliente_id_idx on public.ventas (cliente_id) where cliente_id is not null;
create index if not exists cuenta_movimientos_venta_id_idx on public.cuenta_movimientos (venta_id) where venta_id is not null;
create index if not exists compras_proveedor_id_idx on public.compras (proveedor_id) where proveedor_id is not null;
create index if not exists ofertas_producto_id_idx on public.ofertas (producto_id) where producto_id is not null;
create index if not exists favoritos_producto_id_idx on public.favoritos (producto_id) where producto_id is not null;
create index if not exists favoritos_comercio_id_idx on public.favoritos (comercio_id) where comercio_id is not null;

-- ---------------------------------------------------------------------
-- 2. Funciones
-- ---------------------------------------------------------------------

-- ¿Puede leer estos datos? El permiso del equipo o la clave de administrador.
create or replace function public.puede_leer(p_comercio bigint, p_permiso text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $$
  select coalesce((select auth.role()) = 'service_role', false) or public.puede_en(p_comercio, p_permiso);
$$;

-- Cuántos productos con stock exacto están en el mínimo o debajo (el número
-- de "Qué reponer" en el menú). Igual que hayQueReponer (lib/panel/gestion.ts).
create or replace function public.cuantos_reponer(p_comercio bigint)
returns integer
language sql
stable
security definer
set search_path to ''
as $$
  select case when public.puede_leer(p_comercio, 'vender') then
    (select count(*)::integer from public.productos p
      where p.comercio_id = p_comercio and p.modo = 'exacto' and coalesce(p.stock, 0) <= coalesce(p.stock_minimo, 0))
  else 0 end;
$$;

-- El último costo cargado en Compras de cada producto.
create or replace function public.ultimos_costos(p_comercio bigint)
returns table (producto_id bigint, costo_unitario numeric)
language sql
stable
security definer
set search_path to ''
as $$
  select distinct on (ci.producto_id) ci.producto_id, ci.costo_unitario
  from public.compra_items ci
  join public.compras c on c.id = ci.compra_id
  where c.comercio_id = p_comercio and ci.producto_id is not null and public.puede_leer(p_comercio, 'productos')
  order by ci.producto_id, ci.id desc;
$$;

-- Ventas del local (no anuladas) entre dos momentos: cantidad, total, por
-- medio de pago y por producto (los ítems sueltos, sin producto, por nombre).
create or replace function public.resumen_ventas(p_comercio bigint, p_desde timestamptz, p_hasta timestamptz default 'infinity')
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  with v as (
    select id, total, medio_pago from public.ventas
    where comercio_id = p_comercio and anulada_en is null and creada_en >= p_desde and creada_en < p_hasta
      and public.puede_leer(p_comercio, 'vender')
  ),
  i as (
    select vi.id, vi.producto_id, vi.nombre, vi.cantidad, vi.precio_unitario
    from public.venta_items vi join v on v.id = vi.venta_id
  )
  select jsonb_build_object(
    'cantidad', (select count(*) from v),
    'total', (select coalesce(sum(total), 0) from v),
    'por_medio', coalesce((select jsonb_agg(jsonb_build_object('medio', medio_pago, 'total', t) order by t desc)
      from (select medio_pago, sum(total) t from v group by medio_pago) m), '[]'::jsonb),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('producto_id', producto_id, 'nombre', nombre, 'unidades', unidades, 'vendido', vendido))
      from (
        select producto_id, (array_agg(nombre order by id))[1] nombre, sum(cantidad) unidades, sum(cantidad * precio_unitario) vendido
        from i group by producto_id, case when producto_id is null then nombre end
      ) p), '[]'::jsonb)
  );
$$;

-- Los clientes que deben: saldo y desde cuándo. Los pagos cancelan primero lo
-- más viejo (y un saldo a favor, los fiados siguientes), así que la deuda
-- empieza en el primer fiado cuyo acumulado supera todo lo pagado. Igual que
-- deudaDesde (lib/panel/fiado.ts), con la misma tolerancia de medio centavo.
create or replace function public.deudores_comercio(p_comercio bigint)
returns table (cliente_id bigint, saldo numeric, desde timestamptz)
language sql
stable
security definer
set search_path to ''
as $$
  with s as (
    select sc.cliente_id, sc.saldo from public.saldos_clientes sc
    where sc.comercio_id = p_comercio and sc.saldo > 0 and public.puede_leer(p_comercio, 'vender')
  ),
  m as (
    select m.cliente_id, m.id, m.monto, m.creado_en from public.cuenta_movimientos m
    where m.comercio_id = p_comercio and m.cliente_id in (select s.cliente_id from s)
  ),
  pagado as (
    select m.cliente_id, coalesce(-sum(m.monto) filter (where m.monto < 0), 0) total from m group by m.cliente_id
  ),
  fiados as (
    select m.cliente_id, m.creado_en, sum(m.monto) over (partition by m.cliente_id order by m.creado_en, m.id) acumulado
    from m where m.monto > 0
  )
  select s.cliente_id, s.saldo,
    (select min(f.creado_en) from fiados f join pagado p on p.cliente_id = f.cliente_id
      where f.cliente_id = s.cliente_id and f.acumulado - p.total > 0.005)
  from s;
$$;

revoke execute on function public.puede_leer(bigint, text) from public, anon, authenticated;
revoke execute on function public.cuantos_reponer(bigint) from public, anon;
revoke execute on function public.ultimos_costos(bigint) from public, anon;
revoke execute on function public.resumen_ventas(bigint, timestamptz, timestamptz) from public, anon;
revoke execute on function public.deudores_comercio(bigint) from public, anon;
grant execute on function public.cuantos_reponer(bigint) to authenticated, service_role;
grant execute on function public.ultimos_costos(bigint) to authenticated, service_role;
grant execute on function public.resumen_ventas(bigint, timestamptz, timestamptz) to authenticated, service_role;
grant execute on function public.deudores_comercio(bigint) to authenticated, service_role;
