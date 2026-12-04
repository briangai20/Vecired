-- Los avisos del comercio también le llegan al equipo (2026-12-04).
--
-- Hasta ahora las funciones que avisan (reservas, mensajes, preguntas,
-- reseñas, reclamos, reponer, resumen de la semana) le escribían solo al
-- dueño. En vez de tocar cada una, cuando se crea un aviso para el dueño de un
-- comercio se copia a su equipo, según de qué se trate:
--   - el resumen de la semana: a quien tenga permiso de "Números";
--   - qué reponer: a los encargados y a quien tenga permiso de "Productos";
--   - los datos y la revisión del comercio: solo al dueño;
--   - el resto del panel (reservas, mensajes, preguntas, reseñas): a los encargados.
-- La copia sale también al celular (el disparador pedir_push de cada aviso).
-- Los enlaces viejos /comerciante?seccion=x pasan a /panel/x: a alguien del
-- equipo /comerciante no lo lleva al panel.

create or replace function public.copiar_aviso_al_equipo()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_enlace text := coalesce(new.enlace, '');
  v_para text;
begin
  -- Las copias no se vuelven a copiar (alguien del equipo puede ser dueño de otro comercio).
  if current_setting('vecired.copiando_aviso', true) = 'si' then
    return new;
  end if;
  if v_enlace !~ '^/(panel|comerciante)' then
    return new;
  end if;
  v_para := case
    when v_enlace ~ '^/panel/semana' then 'numeros'
    when v_enlace ~ '^/panel/reponer' then 'productos'
    when v_enlace ~ '(configuracion|^/panel/comercio|^/panel/equipo|^/panel/plan)' or v_enlace = '/panel' then null
    else 'encargado'
  end;
  if v_para is null then
    return new;
  end if;
  v_enlace := regexp_replace(v_enlace, '^/comerciante\?seccion=([a-z]+)', '/panel/\1');

  perform set_config('vecired.copiando_aviso', 'si', true);
  insert into public.notificaciones (usuario_id, titulo, cuerpo, enlace, tono, categoria)
  select distinct m.usuario_id, new.titulo, new.cuerpo, v_enlace, new.tono, new.categoria
  from public.comercios c
  join public.comercio_miembros m on m.comercio_id = c.id
  where c.dueno_id = new.usuario_id
    and c.dado_de_baja_en is null
    and m.usuario_id <> new.usuario_id
    and case v_para
      when 'numeros' then 'numeros' = any (m.permisos)
      when 'productos' then m.rol = 'encargado' or 'productos' = any (m.permisos)
      else m.rol = 'encargado'
    end;
  perform set_config('vecired.copiando_aviso', '', true);
  return new;
end;
$$;

revoke execute on function public.copiar_aviso_al_equipo() from public, anon, authenticated;

create trigger copiar_aviso_al_equipo
after insert on public.notificaciones
for each row execute function public.copiar_aviso_al_equipo();
