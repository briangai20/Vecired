-- Copiar la estructura de un local a otro del mismo dueño (2026-12-21).
--
-- Al abrir una sucursal (o después, con "Traer de otra sucursal"), el local
-- nuevo recibe lo que normalmente es igual en todos los locales:
--   · los proveedores (los que ya tiene con el mismo nombre no se repiten),
--   · a qué proveedor se le compra cada producto (si acá no tiene ninguno),
--   · las tareas del día (las que ya tiene con el mismo texto no se repiten),
--   · qué acciones piden código, si acá todavía no se eligió,
--   · el código del dueño, si acá todavía no tiene (es la misma persona).
-- No se copian clientes, fiado, caja, ventas, stock ni los datos de ARCA:
-- eso es de cada local.

create function public.copiar_estructura(p_origen bigint, p_destino bigint)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proveedores integer;
  v_vinculados integer := 0;
  v_tareas integer;
  v_seguridad boolean := false;
  v_codigo boolean := false;
  p public.productos;
  v_aca bigint;
  v_prov bigint;
begin
  if p_origen = p_destino or not public.mismo_dueno(p_origen, p_destino)
     or not exists (select 1 from public.comercios where id = p_destino and dueno_id = (select auth.uid())) then
    raise exception 'Elegí otro local tuyo';
  end if;

  -- Proveedores
  insert into public.proveedores (comercio_id, nombre, contacto, whatsapp, dias, nota, razon_social, cuit, email, direccion)
  select p_destino, o.nombre, o.contacto, o.whatsapp, o.dias, o.nota, o.razon_social, o.cuit, o.email, o.direccion
  from public.proveedores o
  where o.comercio_id = p_origen
    and not exists (select 1 from public.proveedores d where d.comercio_id = p_destino and lower(trim(d.nombre)) = lower(trim(o.nombre)))
  order by o.id;
  get diagnostics v_proveedores = row_count;

  -- A qué proveedor se le compra cada producto
  for p in select * from public.productos where comercio_id = p_origen and proveedor_id is not null loop
    v_aca := public.producto_en(p_destino, p);
    continue when v_aca is null;
    select d.id into v_prov
    from public.proveedores d join public.proveedores o on o.id = p.proveedor_id
    where d.comercio_id = p_destino and lower(trim(d.nombre)) = lower(trim(o.nombre))
    limit 1;
    continue when v_prov is null;
    update public.productos set proveedor_id = v_prov where id = v_aca and proveedor_id is null;
    if found then
      v_vinculados := v_vinculados + 1;
    end if;
  end loop;

  -- Tareas del día
  insert into public.tareas (comercio_id, texto, momento, dias, dia_mes, rol, activa)
  select p_destino, o.texto, o.momento, o.dias, o.dia_mes, o.rol, o.activa
  from public.tareas o
  where o.comercio_id = p_origen
    and not exists (select 1 from public.tareas d where d.comercio_id = p_destino and lower(trim(d.texto)) = lower(trim(o.texto)))
  order by o.id;
  get diagnostics v_tareas = row_count;

  -- Qué acciones piden código
  insert into public.seguridad_comercio (comercio_id, exigir)
  select p_destino, s.exigir from public.seguridad_comercio s where s.comercio_id = p_origen
  on conflict (comercio_id) do nothing;
  v_seguridad := found;

  -- El código del dueño
  insert into public.codigos_comercio (comercio_id, rol, hash, actualizado_en)
  select p_destino, c.rol, c.hash, now() from public.codigos_comercio c where c.comercio_id = p_origen and c.rol = 'dueno'
  on conflict do nothing;
  v_codigo := found;

  return jsonb_build_object('proveedores', v_proveedores, 'vinculados', v_vinculados, 'tareas', v_tareas, 'seguridad', v_seguridad, 'codigo', v_codigo);
end;
$$;
revoke execute on function public.copiar_estructura(bigint, bigint) from public, anon;
grant execute on function public.copiar_estructura(bigint, bigint) to authenticated;
