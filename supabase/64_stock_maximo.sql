-- Stock máximo (2026-12-23), función opcional "maximo" de Mi gestión.
--
-- Hasta cuánto conviene tener de cada producto: "Qué reponer" no sugiere pedir
-- más que eso y avisa lo que quedó por encima. Vacío: sin tope, como siempre.
-- Que sea mayor que el mínimo lo controla la pantalla y no la base, para que
-- cambiar el mínimo de muchos productos juntos no falle por uno solo; un
-- máximo que no supera al mínimo no se usa (web/src/lib/panel/reposicion.ts).

alter table public.productos add column stock_maximo numeric(12, 3)
  constraint productos_stock_maximo_check check (stock_maximo >= 0 and stock_maximo <= 99999);
alter table public.productos add constraint productos_maximo_entero
  check (unidad <> 'unidad' or stock_maximo is null or stock_maximo = trunc(stock_maximo));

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
-- Una sucursal nueva arranca con los mismos máximos.
select pg_temp.cambiar('public.copiar_producto(bigint,public.productos)', 'material, stock_minimo, color, unidad)', 'material, stock_minimo, stock_maximo, color, unidad)');
select pg_temp.cambiar('public.copiar_producto(bigint,public.productos)', 'p_producto.stock_minimo,', 'p_producto.stock_minimo, p_producto.stock_maximo,');
