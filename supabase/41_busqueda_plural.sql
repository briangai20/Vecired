-- Buscador: singular y plural dan lo mismo ("mascotas" encuentra el comercio
-- cargado como "Mascota"; "flor", las "Flores"), y las palabras se buscan por
-- separado ("alimento perros" encuentra "Alimento para perros").
-- La regla es la misma que singular() en web/src/lib/busqueda.ts: si se cambia
-- una, cambiar la otra. buscar_productos no cambia: la web ya le pasa las
-- palabras sin plural.

-- Una palabra sin plural: lo que queda está dentro de la forma en plural, así
-- que buscar "%mascota%" encuentra "mascota" y "mascotas".
create or replace function public.singular(p_palabra text)
returns text
language sql
immutable parallel safe
set search_path to ''
as $$
  select case
    when length(p_palabra) > 4 and p_palabra ~ '[rlndz]es$' then left(p_palabra, -2)
    when length(p_palabra) > 3 and p_palabra ~ 's$' then left(p_palabra, -1)
    else p_palabra
  end;
$$;

-- Las palabras que importan de lo buscado, en minúscula, sin acentos y sin
-- plural. Sin las de relleno ("para", "de"…), salvo que sean todas de relleno.
create or replace function public.palabras_busqueda(p_texto text)
returns text[]
language sql
immutable parallel safe
set search_path to ''
as $$
  with todas as (
    select w
    from regexp_split_to_table(lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_texto, ''))), '[^a-z0-9]+') w
    where w <> ''
  ),
  utiles as (
    select w from todas
    where w not in ('de', 'del', 'la', 'las', 'el', 'los', 'lo', 'para', 'con', 'y', 'e', 'o', 'en', 'un', 'una', 'unos', 'unas', 'por', 'al', 'a')
  )
  select coalesce(
    (select array_agg(public.singular(w)) from utiles),
    (select array_agg(public.singular(w)) from todas),
    '{}'
  );
$$;

-- Igual que antes, pero cada palabra buscada (sin plural) tiene que estar en
-- el nombre o rubro del comercio, o todas en el nombre o marca de uno de sus
-- productos.
create or replace function public.comercios_cercanos(p_lat double precision, p_lng double precision, p_radio_km double precision default 5, p_busqueda text default null)
returns table(id bigint, nombre text, rubro text, direccion text, zona_id text, lat double precision, lng double precision, whatsapp text, logo_url text, distancia_km double precision)
language sql
stable
set search_path to ''
as $$
  with b as (select public.palabras_busqueda(p_busqueda) as palabras)
  select t.*
  from (
    select c.id, c.nombre, c.rubro, c.direccion, c.zona_id, c.lat, c.lng, c.whatsapp, c.logo_url,
      6371 * 2 * asin(least(1, sqrt(
        power(sin(radians(c.lat - p_lat) / 2), 2)
        + cos(radians(p_lat)) * cos(radians(c.lat)) * power(sin(radians(c.lng - p_lng) / 2), 2)
      ))) as distancia_km
    from public.comercios c, b
    where c.aprobado
      and c.lat is not null and c.lng is not null
      and (
        cardinality(b.palabras) = 0
        or not exists (
          select 1 from unnest(b.palabras) w
          where public.texto_producto(c.nombre, c.rubro, null, null, null, null, null) not like '%' || w || '%'
        )
        or exists (
          select 1 from public.productos p
          where p.comercio_id = c.id and p.activo
            and not exists (
              select 1 from unnest(b.palabras) w
              where public.texto_producto(p.nombre, p.marca, null, null, null, null, null) not like '%' || w || '%'
            )
        )
      )
  ) t
  where t.distancia_km <= p_radio_km
  order by t.distancia_km;
$$;
