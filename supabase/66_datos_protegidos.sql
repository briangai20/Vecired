-- 66. Datos que no se cambian así nomás:
--   * El nombre y apellido de la cuenta no se edita (lo corrige VeciRed).
--   * El nombre de un comercio ya publicado se puede cambiar, pero primero lo
--     revisa un administrador; mientras tanto se sigue viendo el de siempre.
-- Se controla con disparadores (y no sacando permisos) para que la versión
-- publicada de la app siga guardando el resto de los datos sin errores.

create table public.cambios_nombre (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre_actual text not null,
  nombre_nuevo text not null check (length(trim(nombre_nuevo)) between 2 and 80),
  estado text not null default 'pendiente' check (estado in ('pendiente', 'aprobado', 'rechazado', 'cancelado')),
  motivo text check (length(motivo) <= 300),
  pedido_por uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  resuelto_en timestamptz
);
create unique index cambios_nombre_uno_pendiente on public.cambios_nombre (comercio_id) where estado = 'pendiente';
create index cambios_nombre_comercio on public.cambios_nombre (comercio_id, id desc);
create index cambios_nombre_pedido_por on public.cambios_nombre (pedido_por);

alter table public.cambios_nombre enable row level security;
revoke all on public.cambios_nombre from anon, authenticated;
grant select on public.cambios_nombre to authenticated;
create policy "cambios de nombre: los ve el comercio y los administradores" on public.cambios_nombre
  for select to authenticated
  using (public.puede_en(comercio_id, 'comercio') or (select public.es_admin()));

-- Pedir el cambio. Uno solo pendiente por comercio: si ya había otro, lo reemplaza.
create function public.pedir_cambio_nombre(p_comercio bigint, p_nombre text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_nombre text := regexp_replace(trim(coalesce(p_nombre, '')), '\s+', ' ', 'g');
  v_actual text;
  v_pendiente text;
begin
  if not public.puede_en(p_comercio, 'comercio') then
    raise exception 'No tenés permiso para cambiar los datos de este comercio.';
  end if;
  if length(v_nombre) not between 2 and 80 then
    raise exception 'El nombre del comercio tiene que tener entre 2 y 80 letras.';
  end if;
  select nombre into v_actual from public.comercios where id = p_comercio for update;
  if v_nombre = v_actual then
    raise exception 'Ese ya es el nombre de tu comercio.';
  end if;
  select nombre_nuevo into v_pendiente from public.cambios_nombre where comercio_id = p_comercio and estado = 'pendiente';
  if v_pendiente = v_nombre then
    return;
  end if;
  if (select count(*) from public.cambios_nombre where comercio_id = p_comercio and creado_en > now() - interval '1 day') >= 5 then
    raise exception 'Ya pediste varios cambios de nombre hoy. Probá de nuevo mañana.';
  end if;
  perform public.revisar_textos('privado', v_nombre);
  perform public.exigir_codigo(p_comercio, 'comercio', format('Pidió cambiar el nombre del comercio: "%s" → "%s"', v_actual, v_nombre));
  update public.cambios_nombre set estado = 'cancelado', resuelto_en = now() where comercio_id = p_comercio and estado = 'pendiente';
  insert into public.cambios_nombre (comercio_id, nombre_actual, nombre_nuevo, pedido_por)
  values (p_comercio, v_actual, v_nombre, (select auth.uid()));
  perform public.notificar(a.usuario_id, 'Cambio de nombre para revisar', format('%s quiere llamarse "%s".', v_actual, v_nombre), '/admin#nombres')
  from public.administradores a;
end;
$$;

create function public.cancelar_cambio_nombre(p_comercio bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.puede_en(p_comercio, 'comercio') then
    raise exception 'No tenés permiso para cambiar los datos de este comercio.';
  end if;
  update public.cambios_nombre set estado = 'cancelado', resuelto_en = now() where comercio_id = p_comercio and estado = 'pendiente';
end;
$$;

create function public.resolver_cambio_nombre(p_cambio bigint, p_aprobar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  c public.cambios_nombre;
  v_dueno uuid;
  v_motivo text := nullif(left(trim(coalesce(p_motivo, '')), 300), '');
begin
  if not public.es_admin() then
    raise exception 'Solo para administradores';
  end if;
  select * into c from public.cambios_nombre where id = p_cambio and estado = 'pendiente' for update;
  if not found then
    raise exception 'Ese pedido ya no está pendiente.';
  end if;
  if not p_aprobar and v_motivo is null then
    raise exception 'Escribí el motivo para que el comerciante sepa por qué no se cambió.';
  end if;
  update public.cambios_nombre
  set estado = case when p_aprobar then 'aprobado' else 'rechazado' end, motivo = case when p_aprobar then null else v_motivo end, resuelto_en = now()
  where id = c.id;
  if p_aprobar then
    update public.comercios set nombre = c.nombre_nuevo where id = c.comercio_id;
  end if;
  select dueno_id into v_dueno from public.comercios where id = c.comercio_id;
  perform public.notificar(
    v_dueno,
    case when p_aprobar then 'Ya cambiamos el nombre de tu comercio' else 'No cambiamos el nombre de tu comercio' end,
    case when p_aprobar then format('Ahora se ve como "%s".', c.nombre_nuevo) else format('Se sigue viendo como "%s". %s', c.nombre_actual, v_motivo) end,
    '/panel/comercio');
end;
$$;

-- Nadie cambia estos nombres por afuera de lo de arriba. El servidor (sin
-- usuario) y los administradores sí pueden.
create function public.proteger_nombre()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if (select auth.uid()) is null or public.es_admin() then
    return new;
  end if;
  if tg_table_name = 'perfiles' then
    raise exception 'El nombre y apellido no se puede cambiar. Si tiene un error, escribinos a contacto@vecired.com.ar.';
  end if;
  raise exception 'El nombre de un comercio publicado se cambia con una revisión. Actualizá la página y probá de nuevo.';
end;
$$;
create trigger proteger_nombre before update on public.perfiles
  for each row when (old.nombre is distinct from new.nombre and trim(old.nombre) <> '') execute function public.proteger_nombre();
create trigger proteger_nombre before update on public.comercios
  for each row when (old.nombre is distinct from new.nombre and old.aprobado) execute function public.proteger_nombre();

revoke all on function public.pedir_cambio_nombre(bigint, text) from public, anon;
revoke all on function public.cancelar_cambio_nombre(bigint) from public, anon;
revoke all on function public.resolver_cambio_nombre(bigint, boolean, text) from public, anon;
revoke all on function public.proteger_nombre() from public, anon, authenticated;
grant execute on function public.pedir_cambio_nombre(bigint, text) to authenticated;
grant execute on function public.cancelar_cambio_nombre(bigint) to authenticated;
grant execute on function public.resolver_cambio_nombre(bigint, boolean, text) to authenticated;
