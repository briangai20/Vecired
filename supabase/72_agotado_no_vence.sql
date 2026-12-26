-- VeciRed · Lo agotado no vence (2026-12-26)
-- En la página, un producto en 0 (o "no hay") sigue "Agotado" hasta que el
-- comercio lo cambie, así que el aviso diario para revisar el stock deja de
-- contarlo. Lo demás del aviso queda igual (70_revisar_stock.sql).
do $$
declare
  v text := pg_get_functiondef('public.avisar_stock_por_vencer()'::regprocedure);
  v_exacto constant text := 'p.modo = ''exacto'' and p.actualizado_en';
  v_semaforo constant text := 'p.modo = ''semaforo'' and p.actualizado_en';
begin
  if position(v_exacto in v) = 0 or position(v_semaforo in v) = 0 then
    raise exception 'avisar_stock_por_vencer cambió: revisar a mano';
  end if;
  v := replace(v, v_exacto, 'p.modo = ''exacto'' and p.stock > 0 and p.actualizado_en');
  v := replace(v, v_semaforo, 'p.modo = ''semaforo'' and p.semaforo is distinct from ''no'' and p.actualizado_en');
  execute v;
end $$;
