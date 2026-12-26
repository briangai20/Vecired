-- VeciRed · Ofertas programadas, frases propias y ventas en espera (2026-12-26)
-- 1) ofertas.desde: el día que empieza (null = ya empezó). Hasta ese día solo la
--    ve el comercio, no cambia ningún precio y no se avisa a nadie. El aviso a
--    quienes siguen el producto o el comercio sale ese día a las 9.
-- 2) frases_comercio: las respuestas rápidas que escribe cada comercio.
-- 3) "Ventas en espera" (mostrador): se suma a quien ya había elegido funciones.

-- 1) Ofertas programadas -----------------------------------------------------
alter table public.ofertas add column desde date;
grant insert (desde) on public.ofertas to authenticated;

alter policy "ofertas: ver" on public.ofertas using (
  public.puede_en(comercio_id, 'vender')
  or (
    hasta >= (now() at time zone 'America/Argentina/Buenos_Aires')::date
    and (desde is null or desde <= (now() at time zone 'America/Argentina/Buenos_Aires')::date)
    and exists (select 1 from public.comercios c where c.id = ofertas.comercio_id and c.aprobado)
  )
);

do $$
declare
  v text;
  r record;
begin
  for r in
    select * from (values
      ('public.preparar_oferta()',
       '  if tg_op = ''INSERT'' and (select count(*)',
       E'  if tg_op = ''INSERT'' then\n    -- Desde hoy (o antes) es lo mismo que sin fecha: ya empezó.\n    if new.desde <= v_hoy then\n      new.desde := null;\n    end if;\n    if new.desde > new.hasta then\n      raise exception ''La oferta tiene que terminar el día que empieza o después'';\n    end if;\n  end if;\n  if tg_op = ''INSERT'' and (select count(*)'),
      ('public.preparar_oferta()', 'hasta 10 ofertas vigentes a la vez', 'hasta 10 ofertas a la vez, contando las programadas'),
      ('public.precio_vigente(bigint)',
       'and o.hasta >= (now() at time zone ''America/Argentina/Buenos_Aires'')::date',
       'and o.hasta >= (now() at time zone ''America/Argentina/Buenos_Aires'')::date and (o.desde is null or o.desde <= (now() at time zone ''America/Argentina/Buenos_Aires'')::date)'),
      ('public.precio_con_promo(bigint,integer)', 'and x.hasta >= v_hoy', 'and x.hasta >= v_hoy and (x.desde is null or x.desde <= v_hoy)'),
      ('public.avisar_bajas_de_precio()',
       'and o.hasta >= (now() at time zone ''America/Argentina/Buenos_Aires'')::date',
       'and o.hasta >= (now() at time zone ''America/Argentina/Buenos_Aires'')::date and (o.desde is null or o.desde <= (now() at time zone ''America/Argentina/Buenos_Aires'')::date)')
    ) as t(funcion, antes, despues)
  loop
    v := pg_get_functiondef(r.funcion::regprocedure);
    if (length(v) - length(replace(v, r.antes, ''))) / length(r.antes) <> 1 then
      raise exception '% cambió: revisar a mano', r.funcion;
    end if;
    execute replace(v, r.antes, r.despues);
  end loop;
end $$;

-- El aviso, aparte del disparador: lo usan el alta y la tarea de cada mañana.
create function public.avisar_oferta_de(p_oferta bigint)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  o public.ofertas;
  c public.comercios;
  v_producto text;
  u uuid;
begin
  select * into o from public.ofertas where id = p_oferta;
  if not found then
    return;
  end if;
  select * into c from public.comercios where id = o.comercio_id;
  if not found or not c.aprobado then
    return;
  end if;
  if o.producto_id is not null then
    select nombre into v_producto from public.productos where id = o.producto_id;
    for u in
      select distinct f.usuario_id from public.favoritos f
      where f.producto_id = o.producto_id and f.usuario_id <> c.dueno_id
    loop
      perform public.notificar_en(u, 'ofertas', v_producto || ' está en oferta',
        'En ' || c.nombre || ' a $ ' || replace(to_char(round(o.precio_oferta), 'FM999,999,990'), ',', '.') || ' hasta el ' || to_char(o.hasta, 'DD/MM') || '.',
        '/producto/' || o.producto_id);
    end loop;
  end if;
  for u in
    select distinct f.usuario_id from public.favoritos f
    where f.comercio_id = o.comercio_id and f.usuario_id <> c.dueno_id
      and not exists (select 1 from public.favoritos g where g.usuario_id = f.usuario_id and g.producto_id is not distinct from o.producto_id and o.producto_id is not null)
  loop
    perform public.notificar_en(u, 'favoritos', 'Nueva oferta en ' || c.nombre,
      coalesce(v_producto, o.titulo) || ' · hasta el ' || to_char(o.hasta, 'DD/MM') || '.',
      case when o.producto_id is not null then '/producto/' || o.producto_id else '/oferta/' || o.id end);
  end loop;
end;
$$;

create or replace function public.avisar_oferta()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  -- La programada se avisa el día que empieza.
  if new.desde is null then
    perform public.avisar_oferta_de(new.id);
  end if;
  return new;
end;
$$;

create function public.avisar_ofertas_que_empiezan()
returns integer
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id bigint;
  v_cuantas integer := 0;
begin
  for v_id in
    select o.id from public.ofertas o
    left join public.productos p on p.id = o.producto_id
    where o.desde = (now() at time zone 'America/Argentina/Buenos_Aires')::date
      and (o.producto_id is null or p.activo)
  loop
    perform public.avisar_oferta_de(v_id);
    v_cuantas := v_cuantas + 1;
  end loop;
  return v_cuantas;
end;
$$;

revoke all on function public.avisar_oferta_de(bigint) from public, anon, authenticated;
revoke all on function public.avisar_ofertas_que_empiezan() from public, anon, authenticated;

-- 9:00 de Argentina.
select cron.schedule('avisar-ofertas-que-empiezan', '0 12 * * *', 'select public.avisar_ofertas_que_empiezan()');

-- 2) Frases propias -----------------------------------------------------------
create table public.frases_comercio (
  comercio_id bigint primary key references public.comercios (id) on delete cascade,
  frases text[] not null default '{}' check (cardinality(frases) <= 10 and array_position(frases, null) is null and length(array_to_string(frases, '')) <= 3000),
  actualizado_en timestamptz not null default now()
);
alter table public.frases_comercio enable row level security;
revoke all on public.frases_comercio from anon, authenticated;
grant select, insert, update on public.frases_comercio to authenticated;

create policy "frases: ver" on public.frases_comercio for select to authenticated using (public.puede_en(comercio_id, 'vender'));
create policy "frases: cargar" on public.frases_comercio for insert to authenticated with check (public.puede_en(comercio_id, 'comercio'));
create policy "frases: cambiar" on public.frases_comercio for update to authenticated using (public.puede_en(comercio_id, 'comercio')) with check (public.puede_en(comercio_id, 'comercio'));

-- 3) Ventas en espera -----------------------------------------------------------
update public.gestion_comercio set funciones = funciones || 'ventas_espera'::text where not ('ventas_espera' = any (funciones));
