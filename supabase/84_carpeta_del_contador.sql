-- La carpeta del contador: un enlace privado para que mire y baje lo de cada
-- mes, sin cuenta y sin poder cambiar nada. Acá se guarda solo la huella de la
-- clave del enlace: el enlace no se puede reconstruir. Lo abre el servidor
-- (web/src/lib/panel/contador.ts), que controla que siga vigente.
create table public.accesos_contador (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  nombre text not null check (length(trim(nombre)) between 1 and 60),
  clave_hash text not null unique check (clave_hash ~ '^[0-9a-f]{64}$'),
  autor_id uuid references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  vence timestamptz not null default now() + interval '1 year',
  ultimo_ingreso timestamptz
);
create index on public.accesos_contador (comercio_id);
create index on public.accesos_contador (autor_id) where autor_id is not null;
alter table public.accesos_contador enable row level security;
create policy "accesos_contador: ver" on public.accesos_contador for select to authenticated using (public.puede_en(comercio_id, 'plan'));
revoke all on public.accesos_contador from anon, authenticated;
grant select (id, comercio_id, nombre, creado_en, vence, ultimo_ingreso) on public.accesos_contador to authenticated;

create function public.dar_acceso_contador(p_comercio bigint, p_nombre text, p_hash text)
returns void language plpgsql security definer set search_path to ''
as $$
begin
  if not public.puede_en(p_comercio, 'plan') or not public.usa_funcion(p_comercio, 'contador') then
    raise exception 'Solo el dueño puede darle acceso al contador';
  end if;
  p_nombre := trim(coalesce(p_nombre, ''));
  if length(p_nombre) not between 1 and 60 then
    raise exception 'Poné el nombre de tu contador';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('accesos_contador:' || p_comercio, 0));
  delete from public.accesos_contador where comercio_id = p_comercio and vence < now();
  if (select count(*) from public.accesos_contador where comercio_id = p_comercio) >= 3 then
    raise exception 'Ya hay 3 accesos: sacá uno para dar otro';
  end if;
  perform public.exigir_codigo(p_comercio, 'comercio', 'Le dio acceso a la carpeta del contador a ' || p_nombre);
  insert into public.accesos_contador (comercio_id, nombre, clave_hash, autor_id) values (p_comercio, p_nombre, p_hash, (select auth.uid()));
end;
$$;
revoke all on function public.dar_acceso_contador(bigint, text, text) from public, anon;
grant execute on function public.dar_acceso_contador(bigint, text, text) to authenticated;

create function public.sacar_acceso_contador(p_id bigint)
returns void language plpgsql security definer set search_path to ''
as $$
declare
  a public.accesos_contador;
begin
  select * into a from public.accesos_contador where id = p_id;
  if not found or not public.puede_en(a.comercio_id, 'plan') then
    raise exception 'No encontramos ese acceso';
  end if;
  perform public.exigir_codigo(a.comercio_id, 'comercio', 'Le sacó el acceso a la carpeta del contador a ' || a.nombre);
  delete from public.accesos_contador where id = p_id;
end;
$$;
revoke all on function public.sacar_acceso_contador(bigint) from public, anon;
grant execute on function public.sacar_acceso_contador(bigint) to authenticated;

update public.gestion_comercio set funciones = funciones || 'contador'::text where not ('contador' = any (funciones));
