-- VeciRed · Cobrar con dos medios de pago y aviso antes de que venza una reserva (2026-12-26)
-- 1) ventas.medio2 y monto2: la parte que se pagó con el segundo medio. Con el
--    primero (medio_pago) va el resto: total - monto2. No se combina con cuenta
--    corriente ni con lo absorbido.
-- 2) La caja y los totales por medio reparten cada parte donde corresponde.
-- 3) Un descuento "solo en efectivo" se aplica si los dos medios lo tienen.
-- 4) Al comercio le avisamos cuando le quedan 30 minutos para responder una reserva.

alter table public.ventas
  add column medio2 text,
  add column monto2 numeric(12, 2),
  add constraint ventas_dos_medios check (
    (medio2 is null and monto2 is null)
    or (medio2 is not null and monto2 is not null and medio2 in ('efectivo', 'transferencia', 'debito', 'credito', 'qr')
      and medio2 <> medio_pago and medio_pago <> 'fiado' and monto2 > 0 and monto2 < total and absorbido = 0)
  );

alter table public.reservas add column apurada_en timestamptz; -- cuándo se le avisó al comercio que está por vencer

-- Cambia un texto que tiene que estar una sola vez (si no, frena todo).
create function pg_temp.cambiar(v text, a text, b text) returns text language plpgsql as $$
begin
  if (length(v) - length(replace(v, a, ''))) / length(a) <> 1 then
    raise exception 'No está una sola vez: %', a;
  end if;
  return replace(v, a, b);
end $$;

do $$
declare
  v text;
  c text;
begin
  v := pg_get_functiondef('public.registrar_venta(bigint,jsonb,text,bigint,numeric,bigint)'::regprocedure);
  c := pg_get_functiondef('public.cobrar_encargo(bigint,boolean,jsonb,text,bigint,numeric,bigint)'::regprocedure);

  v := pg_temp.cambiar(v, 'p_lista bigint DEFAULT NULL::bigint)', 'p_lista bigint DEFAULT NULL::bigint, p_medio2 text DEFAULT NULL::text, p_monto2 numeric DEFAULT NULL::numeric)');
  v := pg_temp.cambiar(v, 'if v_absorbido < 0 then', $t$if p_medio2 is not null then
    if p_medio2 not in ('efectivo', 'transferencia', 'debito', 'credito', 'qr') or p_medio2 = p_medio or p_medio = 'fiado' then
      raise exception 'Elegí dos medios de pago distintos';
    end if;
    if p_monto2 is null or round(p_monto2, 2) <= 0 then
      raise exception 'Poné cuánto paga con cada medio';
    end if;
    if v_absorbido <> 0 then
      raise exception 'Con dos medios de pago no se absorbe nada';
    end if;
  end if;
  if v_absorbido < 0 then$t$);
  v := pg_temp.cambiar(v, 'public.aplicar_promos(v_venta, p_comercio, p_medio)', 'public.aplicar_promos(v_venta, p_comercio, p_medio || coalesce(''+'' || p_medio2, ''''))');
  v := pg_temp.cambiar(v, 'update public.ventas set total = round(v_total, 2), absorbido = v_absorbido where id = v_venta;', $t$if p_medio2 is not null and round(p_monto2, 2) >= round(v_total, 2) then
    raise exception 'Lo que paga con cada medio tiene que ser menos que el total';
  end if;
  update public.ventas set total = round(v_total, 2), absorbido = v_absorbido, medio2 = p_medio2, monto2 = case when p_medio2 is not null then round(p_monto2, 2) end where id = v_venta;$t$);

  c := pg_temp.cambiar(c, 'p_lista bigint DEFAULT NULL::bigint)', 'p_lista bigint DEFAULT NULL::bigint, p_medio2 text DEFAULT NULL::text, p_monto2 numeric DEFAULT NULL::numeric)');
  c := pg_temp.cambiar(c, 'p_cliente, p_absorbido, p_lista);', 'p_cliente, p_absorbido, p_lista, p_medio2, p_monto2);');

  drop function public.cobrar_encargo(bigint, boolean, jsonb, text, bigint, numeric, bigint);
  drop function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint);
  execute v;
  execute c;

  v := pg_get_functiondef('public.aplicar_promos(bigint,bigint,text)'::regprocedure);
  execute pg_temp.cambiar(v, 'p_medio = any (medios)', 'string_to_array(p_medio, ''+'') <@ medios::text[]');

  v := pg_get_functiondef('public.resumen_ventas(bigint,timestamptz,timestamptz)'::regprocedure);
  v := pg_temp.cambiar(v, 'select id, total, medio_pago from public.ventas', 'select id, total, medio_pago, medio2, coalesce(monto2, 0) monto2 from public.ventas');
  -- Lo devuelto resta de los dos medios en la misma proporción.
  v := pg_temp.cambiar(v, 'select d.id, d.total, ve.medio_pago from', 'select d.id, d.total, ve.medio_pago, ve.medio2, case when ve.medio2 is null then 0 else round(d.total * ve.monto2 / ve.total, 2) end monto2 from');
  v := pg_temp.cambiar(v, 'select medio_pago, total t from v', 'select medio_pago, total - monto2 t from v union all select medio2, monto2 from v where medio2 is not null');
  v := pg_temp.cambiar(v, 'select medio_pago, -total from d', 'select medio_pago, -(total - monto2) from d union all select medio2, -monto2 from d where medio2 is not null');
  execute v;

  v := pg_get_functiondef('public.cuenta_caja(bigint,timestamptz,timestamptz)'::regprocedure);
  v := pg_temp.cambiar(v, 'v.total - v.absorbido monto,', 'v.total - v.absorbido - coalesce(v.monto2, 0) monto,');
  v := pg_temp.cambiar(v, '-(v.total - v.absorbido),', '-(v.total - v.absorbido - coalesce(v.monto2, 0)),');
  v := pg_temp.cambiar(v, E'\n  )\n  select jsonb_build_object(', $t$
    union all
    -- La parte pagada con el segundo medio (el total ya se contó arriba).
    select v.medio2, v.monto2, 'segundo', 0, 0
    from public.ventas v
    where v.comercio_id = p_comercio and v.medio2 is not null and v.creada_en >= p_desde and v.creada_en < p_hasta and v.anulada_en is null
    union all
    select v.medio2, -v.monto2, 'segundo', 0, 0
    from public.ventas v
    where v.comercio_id = p_comercio and v.medio2 is not null and v.creada_en < p_desde and v.anulada_en >= p_desde and v.anulada_en < p_hasta
  )
  select jsonb_build_object($t$);
  execute v;

  -- El aviso: una vez por reserva (o por pedido entero), con 30 minutos o menos.
  select pg_get_functiondef(p.oid) into v from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = 'vencer_reservas';
  v := pg_temp.cambiar(v, 'get diagnostics n = row_count;', $t$get diagnostics n = row_count;

  for fila in
    select * from public.reservas x
    where x.estado = 'pendiente' and x.apurada_en is null
      and public.minutos_abierto(x.comercio_id, x.creada_en, now()) >= p_horas * 60 - 30
    order by x.id
    for update
  loop
    update public.reservas set apurada_en = now()
    where id = fila.id or (fila.pedido is not null and pedido = fila.pedido and estado = 'pendiente');
    continue when fila.pedido is not null and exists (
      select 1 from public.reservas x where x.pedido = fila.pedido and x.id < fila.id and x.estado = 'pendiente'
    );
    select * into c from public.comercios where id = fila.comercio_id;
    perform public.notificar(
      c.dueno_id,
      '⏰ Te quedan menos de 30 minutos para responder',
      coalesce(public.nombre_corto(fila.comprador_id), 'Un cliente') || ' reservó '
        || case when fila.pedido is not null and (select count(*) from public.reservas x where x.pedido = fila.pedido) > 1
             then 'varios productos' else fila.producto_nombre || ' × ' || fila.cantidad end
        || '. Si no respondés, la reserva vence sola.',
      '/comerciante?seccion=reservas#reservas'
    );
  end loop;$t$);
  execute v;
end $$;

revoke all on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint, text, numeric) from public, anon;
revoke all on function public.cobrar_encargo(bigint, boolean, jsonb, text, bigint, numeric, bigint, text, numeric) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint, text, numeric) to authenticated, service_role;
grant execute on function public.cobrar_encargo(bigint, boolean, jsonb, text, bigint, numeric, bigint, text, numeric) to authenticated, service_role;

-- 5) La función se suma a quien ya había elegido las suyas.
update public.gestion_comercio set funciones = funciones || 'dos_medios'::text where not ('dos_medios' = any (funciones));
