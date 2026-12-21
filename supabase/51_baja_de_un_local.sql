-- Baja de un local con sucursales (2026-12-21): dar_de_baja_mi_comercio daba
-- de baja siempre el primer local del dueño y lo pasaba a comprador. Ahora
-- recibe qué local (el elegido en el panel) y solo pasa a comprador si no le
-- queda ningún otro local abierto.

drop function public.dar_de_baja_mi_comercio(text);
create function public.dar_de_baja_mi_comercio(p_motivo text, p_comercio bigint default null)
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  yo uuid := auth.uid();
  c public.comercios;
  v_canceladas integer;
  v_motivo text := trim(coalesce(p_motivo, ''));
begin
  if v_motivo not in ('No me trajo ventas', 'Cerré el local', 'No tengo tiempo', 'Es difícil de usar') and length(v_motivo) < 30 then
    raise exception 'Contanos el motivo de la baja (al menos 30 letras)';
  end if;
  select * into c from public.comercios
  where dueno_id = yo and dado_de_baja_en is null and (p_comercio is null or id = p_comercio)
  order by id limit 1;
  if not found then
    raise exception 'No tenés un comercio activo';
  end if;
  delete from public.reserva_alternativas a using public.reservas r
  where a.reserva_id = r.id and r.comercio_id = c.id and r.estado in ('pendiente', 'alternativa', 'aceptada');
  update public.reservas set estado = 'rechazada', actualizada_en = now()
  where comercio_id = c.id and estado in ('pendiente', 'alternativa', 'aceptada');
  get diagnostics v_canceladas = row_count;
  update public.comercios
  set aprobado = false,
      dado_de_baja_en = now(),
      motivo_baja = left(v_motivo, 2000),
      revisado_en = case when c.aprobado then coalesce(revisado_en, now()) else revisado_en end
  where id = c.id;
  -- Con otra sucursal abierta, sigue siendo comerciante.
  if not exists (select 1 from public.comercios where dueno_id = yo and dado_de_baja_en is null) then
    update public.perfiles set rol = 'comprador' where id = yo;
  end if;
  return v_canceladas;
end;
$$;
revoke execute on function public.dar_de_baja_mi_comercio(text, bigint) from public, anon;
grant execute on function public.dar_de_baja_mi_comercio(text, bigint) to authenticated;
