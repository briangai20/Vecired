-- Equipo del comercio: el dueño suma encargados y empleados, cada uno con su
-- usuario, y elige qué puede hacer cada uno.
--
-- Permisos (los mismos que usa el panel, web/src/lib/panel/secciones.ts):
--   vender     mostrador, reservas, preguntas, reseñas      → todos
--   productos  productos, stock, ofertas, anular ventas     → encargado (o si el dueño lo suma)
--   numeros    estadísticas y números del comercio          → solo si el dueño lo suma
--   comercio   datos, horario, días cerrados                → solo si el dueño lo suma
--   equipo, plan                                            → solo el dueño
--
-- 1. comercio_miembros y comercio_invitaciones.
-- 2. puede_en(comercio, permiso): la única regla de "quién puede qué".
-- 3. Las funciones y reglas que decían "solo el dueño" pasan a usar puede_en
--    con el permiso que corresponde.
-- 4. Funciones para invitar, cambiar y quitar (solo el dueño) y ver el equipo.
-- 5. Quien se registra con un mail invitado entra solo al equipo.

-- ---------------------------------------------------------------------
-- 1. Tablas
-- ---------------------------------------------------------------------
create table public.comercio_miembros (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  usuario_id uuid not null references auth.users (id) on delete cascade,
  rol text not null check (rol in ('encargado', 'empleado')),
  permisos text[] not null default '{}' check (permisos <@ array['productos', 'numeros', 'comercio']::text[]),
  creado_en timestamptz not null default now(),
  unique (comercio_id, usuario_id)
);
create index on public.comercio_miembros (usuario_id);

create table public.comercio_invitaciones (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  email text not null check (email = lower(email) and email like '%@%'),
  rol text not null check (rol in ('encargado', 'empleado')),
  permisos text[] not null default '{}' check (permisos <@ array['productos', 'numeros', 'comercio']::text[]),
  creada_en timestamptz not null default now(),
  unique (comercio_id, email)
);
create index on public.comercio_invitaciones (email);

-- ---------------------------------------------------------------------
-- 2. Quién puede qué
-- ---------------------------------------------------------------------
create function public.puede_en(p_comercio bigint, p_permiso text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.comercios c where c.id = p_comercio and c.dueno_id = (select auth.uid()))
    or exists (
      select 1
      from public.comercio_miembros m
      join public.comercios c on c.id = m.comercio_id
      where m.comercio_id = p_comercio
        and m.usuario_id = (select auth.uid())
        and c.dado_de_baja_en is null
        and (
          p_permiso = 'vender'
          or (p_permiso = 'productos' and (m.rol = 'encargado' or 'productos' = any (m.permisos)))
          or (p_permiso in ('numeros', 'comercio') and p_permiso = any (m.permisos))
        )
    );
$$;
revoke execute on function public.puede_en(bigint, text) from public;
-- También para visitantes sin cuenta: las reglas de lectura públicas la llaman
-- (sin usuario siempre devuelve falso).
grant execute on function public.puede_en(bigint, text) to anon, authenticated;

alter table public.comercio_miembros enable row level security;
alter table public.comercio_invitaciones enable row level security;
create policy "miembros: ver el equipo o el propio" on public.comercio_miembros
  for select to authenticated using (usuario_id = (select auth.uid()) or public.puede_en(comercio_id, 'equipo'));
create policy "invitaciones: ver las del comercio" on public.comercio_invitaciones
  for select to authenticated using (public.puede_en(comercio_id, 'equipo'));
revoke insert, update, delete on public.comercio_miembros, public.comercio_invitaciones from anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Funciones y reglas: de "solo el dueño" al permiso que corresponde
-- ---------------------------------------------------------------------
-- Las funciones se reescriben a partir de su versión actual: cada
-- public.es_dueno(x) pasa a public.puede_en(x, 'permiso').
do $$
declare
  f record;
  def text;
  nuevo text;
begin
  for f in
    select * from (values
      ('aceptar_reserva', 'vender'), ('rechazar_reserva', 'vender'), ('ofrecer_alternativas', 'vender'),
      ('cancelar_reprogramada', 'vender'), ('confirmar_retiro', 'vender'), ('entregar_sin_codigo', 'vender'),
      ('marcar_no_vino', 'vender'), ('marcar_retirada', 'vender'), ('preparar_mensaje', 'vender'),
      ('preparar_pregunta', 'vender'), ('responder_pregunta', 'vender'), ('responder_resena', 'vender'),
      ('registrar_venta', 'vender'), ('anular_venta', 'productos'), ('preparar_oferta', 'productos'),
      ('preparar_oferta_producto', 'productos'), ('estadisticas_comercio', 'numeros')
    ) as t(nombre, permiso)
  loop
    for def in
      select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.proname = f.nombre
    loop
      nuevo := regexp_replace(def, 'public\.es_dueno\(([^()]*)\)', 'public.puede_en(\1, ''' || f.permiso || ''')', 'g');
      if nuevo = def then
        raise exception 'No encontré es_dueno en %', f.nombre;
      end if;
      execute nuevo;
    end loop;
  end loop;
end $$;

-- Fotos de productos y logo: con permiso de productos.
create or replace function public.es_dueno_carpeta(p_carpeta text)
returns boolean
language plpgsql stable security definer set search_path = ''
as $$
begin
  if p_carpeta is null or p_carpeta !~ '^[0-9]+$' then
    return false;
  end if;
  return public.puede_en(p_carpeta::bigint, 'productos');
end;
$$;

-- El comercio (y su equipo) ve el nombre y teléfono de quien le reservó.
create or replace function public.es_cliente_mio(p_perfil uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.reservas r
    where r.comprador_id = p_perfil and public.puede_en(r.comercio_id, 'vender')
  );
$$;

-- Reglas de las tablas.
drop policy "comercios: ver aprobados o propios" on public.comercios;
create policy "comercios: ver aprobados, propios o de mi equipo" on public.comercios
  for select using (aprobado or dueno_id = (select auth.uid()) or public.puede_en(id, 'vender'));
drop policy "comercios: editar el propio" on public.comercios;
create policy "comercios: editar el propio o con permiso" on public.comercios
  for update to authenticated using (public.puede_en(id, 'comercio')) with check (public.puede_en(id, 'comercio'));

drop policy "cierres: ver de comercios aprobados o propios" on public.cierres;
create policy "cierres: ver de comercios aprobados o propios" on public.cierres
  for select using (exists (select 1 from public.comercios c where c.id = comercio_id and c.aprobado) or public.puede_en(comercio_id, 'vender'));
drop policy "cierres: el dueño los carga" on public.cierres;
create policy "cierres: cargar con permiso" on public.cierres for insert to authenticated with check (public.puede_en(comercio_id, 'comercio'));
drop policy "cierres: el dueño los borra" on public.cierres;
create policy "cierres: borrar con permiso" on public.cierres for delete to authenticated using (public.puede_en(comercio_id, 'comercio'));

drop policy "horarios: ver de comercios aprobados o propios" on public.horarios;
create policy "horarios: ver de comercios aprobados o propios" on public.horarios
  for select using (exists (select 1 from public.comercios c where c.id = comercio_id and c.aprobado) or public.puede_en(comercio_id, 'vender'));
drop policy "horarios: el dueño los carga" on public.horarios;
create policy "horarios: cargar con permiso" on public.horarios for insert to authenticated with check (public.puede_en(comercio_id, 'comercio'));
drop policy "horarios: el dueño los cambia" on public.horarios;
create policy "horarios: cambiar con permiso" on public.horarios
  for update to authenticated using (public.puede_en(comercio_id, 'comercio')) with check (public.puede_en(comercio_id, 'comercio'));
drop policy "horarios: el dueño los borra" on public.horarios;
create policy "horarios: borrar con permiso" on public.horarios for delete to authenticated using (public.puede_en(comercio_id, 'comercio'));

drop policy "oferta_productos: cargar" on public.oferta_productos;
create policy "oferta_productos: cargar" on public.oferta_productos
  for insert to authenticated with check (exists (select 1 from public.ofertas o where o.id = oferta_id and public.puede_en(o.comercio_id, 'productos')));
drop policy "oferta_productos: sacar" on public.oferta_productos;
create policy "oferta_productos: sacar" on public.oferta_productos
  for delete to authenticated using (exists (select 1 from public.ofertas o where o.id = oferta_id and public.puede_en(o.comercio_id, 'productos')));

drop policy "ofertas: cargar" on public.ofertas;
create policy "ofertas: cargar" on public.ofertas for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
drop policy "ofertas: cambiar" on public.ofertas;
create policy "ofertas: cambiar" on public.ofertas
  for update to authenticated using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
drop policy "ofertas: borrar" on public.ofertas;
create policy "ofertas: borrar" on public.ofertas for delete to authenticated using (public.puede_en(comercio_id, 'productos'));
-- "ofertas: ver" sigue igual salvo el dueño → cualquiera del equipo.
do $$
declare v text;
begin
  select qual into v from pg_policies where schemaname = 'public' and tablename = 'ofertas' and policyname = 'ofertas: ver';
  v := replace(v, 'es_dueno(comercio_id)', 'puede_en(comercio_id, ''vender''::text)');
  execute 'drop policy "ofertas: ver" on public.ofertas';
  execute format('create policy "ofertas: ver" on public.ofertas for select using (%s)', v);
end $$;

drop policy "preguntas: borrar" on public.preguntas;
create policy "preguntas: borrar" on public.preguntas
  for delete to authenticated using (autor_id = (select auth.uid()) or public.puede_en(comercio_id, 'vender'));

drop policy "productos: ver" on public.productos;
create policy "productos: ver" on public.productos
  for select using ((activo and exists (select 1 from public.comercios c where c.id = comercio_id and c.aprobado)) or public.puede_en(comercio_id, 'vender'));
drop policy "productos: alta del dueño" on public.productos;
create policy "productos: alta con permiso" on public.productos for insert to authenticated with check (public.puede_en(comercio_id, 'productos'));
drop policy "productos: editar del dueño" on public.productos;
create policy "productos: editar con permiso" on public.productos
  for update to authenticated using (public.puede_en(comercio_id, 'productos')) with check (public.puede_en(comercio_id, 'productos'));
drop policy "productos: borrar del dueño" on public.productos;
create policy "productos: borrar con permiso" on public.productos for delete to authenticated using (public.puede_en(comercio_id, 'productos'));

drop policy "reservas: ver propias o de mi comercio" on public.reservas;
create policy "reservas: ver propias o de mi comercio" on public.reservas
  for select using (comprador_id = (select auth.uid()) or public.puede_en(comercio_id, 'vender'));

drop policy "movimientos: ver los de mi comercio" on public.stock_movimientos;
create policy "movimientos: ver los de mi comercio" on public.stock_movimientos for select to authenticated using (public.puede_en(comercio_id, 'productos'));

drop policy "ventas: ver las de mi comercio" on public.ventas;
create policy "ventas: ver las de mi comercio" on public.ventas for select to authenticated using (public.puede_en(comercio_id, 'vender'));
drop policy "venta_items: ver los de mi comercio" on public.venta_items;
create policy "venta_items: ver los de mi comercio" on public.venta_items
  for select to authenticated using (exists (select 1 from public.ventas v where v.id = venta_id and public.puede_en(v.comercio_id, 'vender')));

drop policy "verificaciones: ver la propia" on public.verificaciones_comercio;
create policy "verificaciones: ver la propia" on public.verificaciones_comercio
  for select to authenticated using (public.puede_en(comercio_id, 'comercio') or public.es_admin());
drop policy "verificaciones: alta de la propia" on public.verificaciones_comercio;
create policy "verificaciones: alta de la propia" on public.verificaciones_comercio for insert to authenticated with check (public.puede_en(comercio_id, 'comercio'));
drop policy "verificaciones: editar la propia" on public.verificaciones_comercio;
create policy "verificaciones: editar la propia" on public.verificaciones_comercio
  for update to authenticated using (public.puede_en(comercio_id, 'comercio')) with check (public.puede_en(comercio_id, 'comercio'));

drop policy "vistas: ver del dueño" on public.vistas;
create policy "vistas: ver con permiso" on public.vistas for select to authenticated using (public.puede_en(comercio_id, 'numeros'));

-- ---------------------------------------------------------------------
-- 4. Manejar el equipo (solo el dueño)
-- ---------------------------------------------------------------------
create function public.permisos_validos(p_permisos text[])
returns text[]
language sql immutable set search_path = ''
as $$
  select coalesce(array_agg(distinct x order by x), '{}') from unnest(coalesce(p_permisos, '{}')) x
  where x in ('productos', 'numeros', 'comercio');
$$;

-- Si la persona ya tiene cuenta, entra directo; si no, queda invitada y entra
-- cuando se registre con ese mail. Devuelve 'agregado' o 'invitado'.
create function public.invitar_miembro(p_comercio bigint, p_email text, p_rol text, p_permisos text[])
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(coalesce(p_email, '')));
  v_usuario uuid;
  c public.comercios;
begin
  select * into c from public.comercios where id = p_comercio;
  if not found or not public.puede_en(p_comercio, 'equipo') then
    raise exception 'Solo el dueño del comercio puede sumar gente al equipo';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Revisá el mail: no parece válido';
  end if;
  if p_rol not in ('encargado', 'empleado') then
    raise exception 'Elegí si es encargado o empleado';
  end if;
  if (select count(*) from public.comercio_miembros where comercio_id = p_comercio)
     + (select count(*) from public.comercio_invitaciones where comercio_id = p_comercio) >= 20 then
    raise exception 'El equipo puede tener hasta 20 personas';
  end if;
  select id into v_usuario from auth.users where lower(email) = v_email limit 1;
  if v_usuario = c.dueno_id then
    raise exception 'Ese mail es el tuyo: vos ya sos el dueño';
  end if;
  if v_usuario is not null then
    insert into public.comercio_miembros (comercio_id, usuario_id, rol, permisos)
    values (p_comercio, v_usuario, p_rol, public.permisos_validos(p_permisos))
    on conflict (comercio_id, usuario_id) do update set rol = excluded.rol, permisos = excluded.permisos;
    delete from public.comercio_invitaciones where comercio_id = p_comercio and email = v_email;
    perform public.notificar(v_usuario, 'Te sumaron al equipo de ' || c.nombre, 'Entrá al panel del comercio para empezar.', '/panel');
    return 'agregado';
  end if;
  insert into public.comercio_invitaciones (comercio_id, email, rol, permisos)
  values (p_comercio, v_email, p_rol, public.permisos_validos(p_permisos))
  on conflict (comercio_id, email) do update set rol = excluded.rol, permisos = excluded.permisos, creada_en = now();
  return 'invitado';
end;
$$;

create function public.cambiar_miembro(p_miembro bigint, p_rol text, p_permisos text[])
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.comercio_miembros;
begin
  select * into m from public.comercio_miembros where id = p_miembro;
  if not found or not public.puede_en(m.comercio_id, 'equipo') then
    raise exception 'Persona no encontrada';
  end if;
  if p_rol not in ('encargado', 'empleado') then
    raise exception 'Elegí si es encargado o empleado';
  end if;
  update public.comercio_miembros set rol = p_rol, permisos = public.permisos_validos(p_permisos) where id = p_miembro;
end;
$$;

-- Quita a alguien del equipo (o lo hace la persona misma, para salirse).
create function public.quitar_miembro(p_miembro bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  m public.comercio_miembros;
begin
  select * into m from public.comercio_miembros where id = p_miembro;
  if not found or not (public.puede_en(m.comercio_id, 'equipo') or m.usuario_id = (select auth.uid())) then
    raise exception 'Persona no encontrada';
  end if;
  delete from public.comercio_miembros where id = p_miembro;
end;
$$;

create function public.cancelar_invitacion(p_invitacion bigint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  i public.comercio_invitaciones;
begin
  select * into i from public.comercio_invitaciones where id = p_invitacion;
  if not found or not public.puede_en(i.comercio_id, 'equipo') then
    raise exception 'Invitación no encontrada';
  end if;
  delete from public.comercio_invitaciones where id = p_invitacion;
end;
$$;

-- El equipo con nombre y mail (solo el dueño), y las invitaciones pendientes.
create function public.equipo_de(p_comercio bigint)
returns table (id bigint, tipo text, nombre text, email text, rol text, permisos text[], desde timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.puede_en(p_comercio, 'equipo') then
    raise exception 'Solo el dueño ve el equipo';
  end if;
  return query
    select m.id, 'miembro'::text, coalesce(nullif(p.nombre, ''), split_part(u.email, '@', 1))::text, u.email::text, m.rol, m.permisos, m.creado_en
    from public.comercio_miembros m
    join auth.users u on u.id = m.usuario_id
    left join public.perfiles p on p.id = m.usuario_id
    where m.comercio_id = p_comercio
    union all
    select i.id, 'invitacion'::text, null::text, i.email, i.rol, i.permisos, i.creada_en
    from public.comercio_invitaciones i
    where i.comercio_id = p_comercio
    order by 7;
end;
$$;

revoke execute on function public.invitar_miembro(bigint, text, text, text[]) from public, anon;
revoke execute on function public.cambiar_miembro(bigint, text, text[]) from public, anon;
revoke execute on function public.quitar_miembro(bigint) from public, anon;
revoke execute on function public.cancelar_invitacion(bigint) from public, anon;
revoke execute on function public.equipo_de(bigint) from public, anon;
grant execute on function public.invitar_miembro(bigint, text, text, text[]) to authenticated;
grant execute on function public.cambiar_miembro(bigint, text, text[]) to authenticated;
grant execute on function public.quitar_miembro(bigint) to authenticated;
grant execute on function public.cancelar_invitacion(bigint) to authenticated;
grant execute on function public.equipo_de(bigint) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Quien se registra con un mail invitado entra solo al equipo
-- ---------------------------------------------------------------------
create function public.aceptar_invitaciones()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_email text;
  i public.comercio_invitaciones;
begin
  select lower(email) into v_email from auth.users where id = new.id;
  for i in select * from public.comercio_invitaciones where email = v_email loop
    insert into public.comercio_miembros (comercio_id, usuario_id, rol, permisos)
    values (i.comercio_id, new.id, i.rol, i.permisos)
    on conflict (comercio_id, usuario_id) do nothing;
    perform public.notificar(new.id, 'Ya sos parte del equipo de ' || (select nombre from public.comercios where id = i.comercio_id), 'Entrá al panel del comercio para empezar.', '/panel');
    delete from public.comercio_invitaciones where id = i.id;
  end loop;
  return new;
end;
$$;
revoke execute on function public.aceptar_invitaciones() from public, anon, authenticated;
create trigger aceptar_invitaciones after insert on public.perfiles for each row execute function public.aceptar_invitaciones();
