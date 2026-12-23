-- Etiquetas de balanza (2026-12-23): el código de barras que imprime la
-- balanza trae el número de producto y el peso o el importe. Es una función
-- opcional ("balanza" en Mi gestión). Acá se guarda cómo arma el código la
-- balanza de cada comercio; lo lee web/src/lib/panel/balanza.ts:
--   [{"prefijo": "20", "producto": 5, "valor": "peso" | "pesos" | "centavos"}]
-- El número de producto de la balanza va en productos.codigo.

alter table public.gestion_comercio
  add column balanza jsonb not null default '[]'
  check (jsonb_typeof(balanza) = 'array' and length(balanza::text) <= 600);

-- Una sucursal nueva también copia el formato (igual que el redondeo).
create function pg_temp.cambiar(p_firma text, p_antes text, p_despues text)
returns void
language plpgsql
as $$
declare
  d text := pg_get_functiondef(p_firma::regprocedure);
begin
  if (length(d) - length(replace(d, p_antes, ''))) <> length(p_antes) then
    raise exception 'En % tiene que estar una sola vez: %', p_firma, p_antes;
  end if;
  execute replace(d, p_antes, p_despues);
end;
$$;
select pg_temp.cambiar('public.copiar_estructura(bigint,bigint)',
  'insert into public.gestion_comercio (comercio_id, redondeo, funciones)',
  'insert into public.gestion_comercio (comercio_id, redondeo, balanza, funciones)');
select pg_temp.cambiar('public.copiar_estructura(bigint,bigint)',
  'select p_destino, g.redondeo, array_remove(g.funciones, ''pases'')',
  'select p_destino, g.redondeo, g.balanza, array_remove(g.funciones, ''pases'')');
