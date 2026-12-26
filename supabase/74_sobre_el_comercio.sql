-- VeciRed · Sobre el comercio y "Lo que esperás" (2026-12-26)
-- 1) Datos opcionales que se ven en la página del comercio: una descripción
--    corta, con qué se puede pagar y su Instagram (solo el usuario, sin enlaces).
--    Son aparte de las redes de la verificación, que siguen sin mostrarse.
-- 2) La descripción pasa por el mismo control de palabras que los productos.
-- 3) Cada persona puede leer qué productos espera (solo los suyos), para verlos
--    juntos en Favoritos. Anotarse y cancelar sigue siendo con esperar_stock().

alter table public.comercios
  add column descripcion text check (length(descripcion) <= 300),
  add column medios_pago text[] not null default '{}' check (medios_pago <@ array['efectivo', 'transferencia', 'debito', 'credito', 'qr']),
  add column instagram text check (instagram ~ '^[a-z0-9._]{1,30}$');

grant insert (descripcion, medios_pago, instagram), update (descripcion, medios_pago, instagram) on public.comercios to authenticated;

do $$
declare
  v text := pg_get_functiondef('public.moderar()'::regprocedure);
  v_antes constant text := 'when ''comercios'' then perform public.revisar_textos(''privado'', new.nombre);';
begin
  if position(v_antes in v) = 0 then
    raise exception 'moderar cambió: revisar a mano';
  end if;
  execute replace(v, v_antes, v_antes || ' perform public.revisar_textos(''catalogo'', new.descripcion);');
end $$;

drop trigger moderar_comercios on public.comercios;
create trigger moderar_comercios
before insert or update of nombre, descripcion on public.comercios
for each row execute function public.moderar();

grant select on public.esperas_stock to authenticated;
create policy "esperas: ver las propias" on public.esperas_stock
for select to authenticated using (usuario_id = (select auth.uid()));
