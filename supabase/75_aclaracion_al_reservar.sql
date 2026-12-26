-- VeciRed · Aclaración al reservar (2026-12-26)
-- El cliente puede dejar una nota corta con la reserva ("si no hay azul, llevo
-- negro"). La ven él y el comercio, igual que el resto de la reserva, y pasa por
-- el mismo control de palabras que los mensajes. No se puede cambiar después.

alter table public.reservas add column nota text check (length(nota) between 1 and 200);
grant select (nota), insert (nota) on public.reservas to authenticated;

do $$
declare
  v text := pg_get_functiondef('public.moderar()'::regprocedure);
  v_antes constant text := 'when ''mensajes'' then perform public.revisar_textos(''privado'', new.texto);';
begin
  if position(v_antes in v) = 0 then
    raise exception 'moderar cambió: revisar a mano';
  end if;
  execute replace(v, v_antes, v_antes || ' when ''reservas'' then perform public.revisar_textos(''privado'', new.nota);');
end $$;

create trigger moderar_reservas
before insert on public.reservas
for each row when (new.nota is not null) execute function public.moderar();

-- El pedido del carrito lleva la nota en todos sus productos (se muestra una vez).
-- Se reemplaza la función: con un dato más y sin él sigue andando igual.
do $$
declare
  v text := pg_get_functiondef('public.reservar_pedido(jsonb, text, boolean)'::regprocedure);
  v_nueva text;
begin
  v_nueva := replace(v, 'p_ya boolean DEFAULT false)', 'p_ya boolean DEFAULT false, p_nota text DEFAULT null)');
  v_nueva := replace(v_nueva, 'medio_pago, pedido, retiro_ya)', 'medio_pago, pedido, retiro_ya, nota)');
  v_nueva := replace(v_nueva, 'v_pedido, coalesce(p_ya, false)', 'v_pedido, coalesce(p_ya, false), nullif(left(trim(p_nota), 200), '''')');
  if v_nueva not like '%p_nota text DEFAULT null)%' or v_nueva not like '%retiro_ya, nota)%' or v_nueva not like '%left(trim(p_nota), 200)%' then
    raise exception 'reservar_pedido cambió: revisar a mano';
  end if;
  drop function public.reservar_pedido(jsonb, text, boolean);
  execute v_nueva;
end $$;

revoke all on function public.reservar_pedido(jsonb, text, boolean, text) from public, anon;
grant execute on function public.reservar_pedido(jsonb, text, boolean, text) to authenticated;

notify pgrst, 'reload schema';
