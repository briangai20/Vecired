-- VeciRed · "También estamos en" (2026-12-26)
-- El dueño de varios locales elige cuáles se muestran entre sí en su página.
-- Apagado de entrada: puede tener negocios distintos y no querer juntarlos.
-- Solo lo cambia el dueño, con mostrar_sucursales() (la columna no se edita directo).

alter table public.comercios add column mostrar_sucursales boolean not null default false;

create function public.mostrar_sucursales(p_locales bigint[])
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Tu sesión venció. Volvé a ingresar.';
  end if;
  -- Los rechazados no se tocan: cualquier cambio del dueño los manda de nuevo a revisión.
  update public.comercios c
  set mostrar_sucursales = c.id = any (coalesce(p_locales, '{}'))
  where c.dueno_id = (select auth.uid())
    and c.dado_de_baja_en is null
    and c.motivo_rechazo is null
    and c.mostrar_sucursales is distinct from (c.id = any (coalesce(p_locales, '{}')));
end;
$$;

revoke all on function public.mostrar_sucursales(bigint[]) from public, anon;
grant execute on function public.mostrar_sucursales(bigint[]) to authenticated;
