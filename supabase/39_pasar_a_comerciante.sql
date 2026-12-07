-- Un comprador puede pasar a vender sin crear otra cuenta (2026-12-07).
--
-- Antes, quien se había registrado para comprar tenía que crear una cuenta
-- nueva con otro mail para sumar su comercio. Ahora, desde "Soy comerciante",
-- pasa su cuenta a comerciante y sigue pudiendo reservar como cualquier vecino.
-- El rol no se puede cambiar a mano (perfiles no deja editar esa columna).

create or replace function public.pasar_a_comerciante()
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Ingresá a tu cuenta';
  end if;
  update public.perfiles set rol = 'comerciante'
  where id = (select auth.uid()) and rol = 'comprador';
end;
$$;
revoke execute on function public.pasar_a_comerciante() from public, anon;
grant execute on function public.pasar_a_comerciante() to authenticated;
