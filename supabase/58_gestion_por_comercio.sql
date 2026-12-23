-- Mi gestión (2026-12-23): cada comercio elige qué funciones del panel usa.
--
-- El rubro sugiere (web/src/lib/panel/modulos.ts) y el dueño decide. Sin fila,
-- el comercio todavía no eligió: ve todo, como siempre. Con fila, ve solo lo
-- que está en "funciones". Apagar una función la esconde y no borra nada.

create table public.gestion_comercio (
  comercio_id bigint primary key references public.comercios (id) on delete cascade,
  -- ids de las funciones prendidas: {'ticket','clientes','compras'}
  funciones text[] not null default '{}' check (cardinality(funciones) <= 40 and array_position(funciones, null) is null and length(array_to_string(funciones, ',')) <= 1000),
  actualizado_en timestamptz not null default now()
);

alter table public.gestion_comercio enable row level security;

-- La lee todo el equipo (arma su menú); la cambia solo el dueño.
create policy "gestion_comercio: ver" on public.gestion_comercio for select to authenticated
  using (public.puede_en(comercio_id, 'vender'));
create policy "gestion_comercio: elegir" on public.gestion_comercio for insert to authenticated
  with check (public.es_dueno(comercio_id));
create policy "gestion_comercio: cambiar" on public.gestion_comercio for update to authenticated
  using (public.es_dueno(comercio_id)) with check (public.es_dueno(comercio_id));

revoke all on public.gestion_comercio from anon, authenticated;
grant select, insert, update on public.gestion_comercio to authenticated;

-- ¿El comercio usa esta función? (para lo que hace la base sola)
create function public.usa_funcion(p_comercio bigint, p_funcion text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select p_funcion = any (g.funciones) from public.gestion_comercio g where g.comercio_id = p_comercio), true);
$$;
revoke execute on function public.usa_funcion(bigint, text) from public, anon, authenticated;

-- Lo que la base hace sola también respeta lo apagado. Se cambia un renglón de
-- cada función y el resto queda igual (si no lo encuentra, no aplica nada).
do $do$
declare
  v text;
  nueva text;
  c record;
begin
  for c in
    select * from (values
      -- Con las promos apagadas, la venta no descuenta nada (igual que la pantalla).
      ('aplicar_promos',
       'if n = 0 or not exists (select 1 from public.promos',
       'if n = 0 or not public.usa_funcion(p_comercio, ''promos'') or not exists (select 1 from public.promos'),
      -- Con Compras y qué reponer apagado, no llega el aviso de que algo se terminó.
      ('avisar_reponer',
       'if new.modo <> ''exacto'' or new.stock is null',
       'if not public.usa_funcion(new.comercio_id, ''compras'') or new.modo <> ''exacto'' or new.stock is null'),
      -- Una sucursal nueva arranca con la misma gestión que el otro local, y en
      -- los dos aparecen los pases (que con un solo local no se ofrecen).
      ('copiar_estructura',
       'return jsonb_build_object(''proveedores''',
       'insert into public.gestion_comercio (comercio_id, funciones)
  select p_destino, array_remove(g.funciones, ''pases'') || ''pases''::text from public.gestion_comercio g where g.comercio_id = p_origen
  on conflict (comercio_id) do nothing;
  if found then
    update public.gestion_comercio set funciones = funciones || ''pases''::text where comercio_id = p_origen and not (''pases'' = any (funciones));
  end if;

  return jsonb_build_object(''proveedores''')
    ) t(funcion, viejo, nuevo)
  loop
    select pg_get_functiondef(p.oid) into strict v from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = c.funcion;
    nueva := replace(v, c.viejo, c.nuevo);
    if nueva = v then
      raise exception 'No se encontró qué cambiar en %', c.funcion;
    end if;
    execute nueva;
  end loop;
end;
$do$;
