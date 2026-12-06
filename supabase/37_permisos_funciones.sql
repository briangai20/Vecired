-- Funciones que cualquiera (sin cuenta) podía ejecutar sin necesitarlo (2026-12-05).
--
-- Quedan abiertas a anon solo puede_en (la usan reglas de tablas que lee la web
-- pública) y corregir_busqueda (el buscador sin cuenta).

-- Funciones de triggers: nadie las llama a mano.
revoke execute on function public.actualizar_foto_resenas() from public, anon, authenticated;
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;

-- Solo con sesión iniciada (reglas para authenticated, el panel y el sitio con usuario).
revoke execute on function public.es_admin() from public, anon;
revoke execute on function public.es_cliente_mio(uuid) from public, anon;
revoke execute on function public.es_comerciante() from public, anon;
revoke execute on function public.es_dueno(bigint) from public, anon;
revoke execute on function public.es_dueno_carpeta(text) from public, anon;
grant execute on function public.es_admin() to authenticated;
grant execute on function public.es_cliente_mio(uuid) to authenticated;
grant execute on function public.es_comerciante() to authenticated;
grant execute on function public.es_dueno(bigint) to authenticated;
grant execute on function public.es_dueno_carpeta(text) to authenticated;

-- precio_con_promo: la usa el trigger preparar_reserva (corre como quien crea
-- la reserva, que siempre tiene cuenta).
revoke execute on function public.precio_con_promo(bigint, integer) from public, anon;
grant execute on function public.precio_con_promo(bigint, integer) to authenticated;

-- Internas: solo las llaman otras funciones security definer.
revoke execute on function public.precio_vigente(bigint) from public, anon, authenticated;
revoke execute on function public.problema_texto(text, text) from public, anon, authenticated;
