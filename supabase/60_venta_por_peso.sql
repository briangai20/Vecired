-- Venta por peso o a granel (2026-12-23), opcional en "Mi gestión".
--
-- Cada producto dice cómo se vende: por unidad (como siempre) o por kilo,
-- metro o litro. En los segundos el precio, el costo y el stock son por kilo
-- (metro, litro) y las cantidades aceptan hasta 3 decimales: 0,235 kg. Lo que
-- se vende por unidad sigue siendo entero, y lo controla la base.
-- El importe de cada renglón se redondea a centavos (la misma cuenta que
-- web/src/lib/panel/peso.ts). Lo que va por peso no se reserva por la web.

alter table public.productos add column unidad text not null default 'unidad' check (unidad in ('unidad', 'kg', 'metro', 'litro'));

-- ---------------------------------------------------------------------
-- Las cantidades pasan de enteras a decimales. Los disparadores que miran la
-- columna stock no dejan cambiarla: se sacan y se vuelven a poner igual.
-- ---------------------------------------------------------------------
drop trigger anotar_movimiento on public.productos;
drop trigger avisar_reponer on public.productos;
alter table public.productos alter column stock type numeric, alter column stock_minimo type numeric;
create trigger anotar_movimiento after insert or update of stock on public.productos for each row execute function public.anotar_movimiento();
create trigger avisar_reponer after update of stock on public.productos for each row execute function public.avisar_reponer();
alter table public.productos add constraint productos_stock_entero check (
  scale(trim_scale(stock)) <= 3 and scale(trim_scale(stock_minimo)) <= 3
  and (unidad <> 'unidad' or (coalesce(stock, 0) = trunc(coalesce(stock, 0)) and coalesce(stock_minimo, 0) = trunc(coalesce(stock_minimo, 0)))));

alter table public.stock_movimientos alter column cantidad type numeric, alter column stock_resultante type numeric;
alter table public.conteos_producto alter column ultima_diferencia type numeric;
alter table public.devolucion_items alter column cantidad type numeric;
alter table public.venta_items drop constraint venta_items_cantidad_check, alter column cantidad type numeric, alter column sin_stock type numeric,
  add constraint venta_items_cantidad_check check (cantidad > 0 and cantidad <= 9999);
alter table public.compra_items drop constraint compra_items_cantidad_check, alter column cantidad type numeric,
  add constraint compra_items_cantidad_check check (cantidad > 0 and cantidad <= 99999);
alter table public.perdidas drop constraint perdidas_cantidad_check, alter column cantidad type numeric,
  add constraint perdidas_cantidad_check check (cantidad > 0 and cantidad <= 99999);
alter table public.vencimientos drop constraint vencimientos_cantidad_check, alter column cantidad type numeric,
  add constraint vencimientos_cantidad_check check (cantidad > 0 and cantidad <= 99999);

-- La unidad queda guardada en cada renglón: si mañana el producto pasa de
-- unidad a kilo, lo viejo se sigue leyendo como fue.
alter table public.venta_items add column unidad text not null default 'unidad';
alter table public.compra_items add column unidad text not null default 'unidad';
alter table public.devolucion_items add column unidad text not null default 'unidad';
alter table public.perdidas add column unidad text not null default 'unidad';
alter table public.stock_movimientos add column unidad text not null default 'unidad';

create function public.guardar_unidad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'devolucion_items' then
    new.unidad := coalesce((select vi.unidad from public.venta_items vi where vi.id = new.venta_item_id), 'unidad');
  else
    new.unidad := coalesce((select p.unidad from public.productos p where p.id = new.producto_id), 'unidad');
  end if;
  return new;
end;
$$;
revoke execute on function public.guardar_unidad() from public, anon, authenticated;
create trigger guardar_unidad before insert on public.venta_items for each row execute function public.guardar_unidad();
create trigger guardar_unidad before insert on public.compra_items for each row execute function public.guardar_unidad();
create trigger guardar_unidad before insert on public.devolucion_items for each row execute function public.guardar_unidad();
create trigger guardar_unidad before insert on public.perdidas for each row execute function public.guardar_unidad();
create trigger guardar_unidad before insert on public.stock_movimientos for each row execute function public.guardar_unidad();

-- ---------------------------------------------------------------------
-- Ayudas (internas)
-- ---------------------------------------------------------------------

-- La cantidad que llega de la pantalla: entera si va por unidad, hasta 3
-- decimales si va por peso (0,2355 kg → 0,236). null si no vino nada.
create function public.cantidad_de(p_unidad text, p_texto text)
returns numeric
language plpgsql
immutable
set search_path = ''
as $$
declare
  n numeric := p_texto::numeric;
begin
  if coalesce(p_unidad, 'unidad') = 'unidad' then
    if n <> trunc(n) then
      raise exception 'Ese producto se vende por unidad: la cantidad tiene que ser entera';
    end if;
    return trunc(n);
  end if;
  return trim_scale(round(n, 3));
end;
$$;

-- "38", "1,5 kg".
create function public.texto_cantidad(p_cantidad numeric, p_unidad text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(trim_scale(p_cantidad)::text, '.', ',') || case p_unidad when 'kg' then ' kg' when 'metro' then ' m' when 'litro' then ' l' else '' end;
$$;

-- Cuántos bultos lleva un pase: las unidades, y 1 por cada producto por peso.
create function public.bultos_de(p_items jsonb)
returns integer
language sql
immutable
set search_path = ''
as $$
  select sum(case when coalesce(i ->> 'unidad', 'unidad') = 'unidad' then (i ->> 'cantidad')::numeric else 1 end)::integer from jsonb_array_elements(p_items) i;
$$;
revoke execute on function public.cantidad_de(text, text) from public, anon, authenticated;
revoke execute on function public.texto_cantidad(numeric, text) from public, anon, authenticated;
revoke execute on function public.bultos_de(jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Lo que va por peso no se reserva por la web: se pesa en el local.
-- ---------------------------------------------------------------------
create function public.reservar_por_unidad()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p record;
begin
  select nombre, unidad into p from public.productos where id = new.producto_id;
  if p.unidad <> 'unidad' then
    raise exception '% se vende suelto: se pesa o se mide en el local y no se puede reservar', p.nombre;
  end if;
  return new;
end;
$$;
revoke execute on function public.reservar_por_unidad() from public, anon, authenticated;
create trigger aa_reservar_por_unidad before insert or update of producto_id on public.reservas for each row execute function public.reservar_por_unidad();

-- ---------------------------------------------------------------------
-- Las funciones que usaban cantidades enteras. Son las mismas de antes con
-- estos cambios puntuales; si alguno no se encuentra, la migración se corta.
-- ---------------------------------------------------------------------
create function pg_temp.cambiar(p_firma text, p_cambios text[], p_rehacer boolean default false)
returns void
language plpgsql
as $$
declare
  d text := pg_get_functiondef(p_firma::regprocedure);
  i integer;
begin
  for i in 1..array_length(p_cambios, 1) loop
    if position(p_cambios[i][1] in d) = 0 then
      raise exception 'En % no está: %', p_firma, p_cambios[i][1];
    end if;
    d := replace(d, p_cambios[i][1], p_cambios[i][2]);
  end loop;
  -- Si cambian los parámetros o lo que devuelve, hay que borrarla antes.
  if p_rehacer then
    execute 'drop function ' || p_firma;
  end if;
  execute d;
end;
$$;

select pg_temp.cambiar('public.anotar_movimiento()', array[
  ['v_antes integer', 'v_antes numeric'],
  ['v_ahora integer', 'v_ahora numeric']]);

select pg_temp.cambiar('public.avisar_reponer()', array[
  ['v_umbral integer', 'v_umbral numeric'],
  ['''Quedan '' || new.stock || '' (tu mínimo es '' || v_umbral || '').''', '''Quedan '' || public.texto_cantidad(new.stock, new.unidad) || '' (tu mínimo es '' || public.texto_cantidad(v_umbral, new.unidad) || '').''']]);

select pg_temp.cambiar('public.controlar_producto()', array[
  ['coalesce(old.stock, 0)::text else ''sin contar'' end, coalesce(new.stock, 0))', 'public.texto_cantidad(coalesce(old.stock, 0), old.unidad) else ''sin contar'' end, public.texto_cantidad(coalesce(new.stock, 0), new.unidad))']]);

select pg_temp.cambiar('public.aplicar_conteo(bigint,jsonb)', array[
  ['v_cant integer;', 'v_cant numeric;'],
  ['v_cant := (it ->> ''cantidad'')::integer;', 'v_cant := public.cantidad_de((select x.unidad from public.productos x where x.id = (it ->> ''producto'')::bigint), it ->> ''cantidad'');'],
  ['coalesce(p.stock, 0)::text else ''sin contar'' end, v_cant)', 'public.texto_cantidad(coalesce(p.stock, 0), p.unidad) else ''sin contar'' end, public.texto_cantidad(v_cant, p.unidad))']]);

select pg_temp.cambiar('public.aplicar_promos(bigint,bigint,text)', array[
  ['cants integer[];', 'cants numeric[];'],
  ['libres integer[];', 'libres numeric[];'],
  ['cants[i] < 1', 'cants[i] <= 0'],
  ['array_fill(0, array[n])', 'array_fill(0::numeric, array[n])'],
  ['greatest(0, cants[i] * precs[i] - descs[i])', 'greatest(0, round(cants[i] * precs[i]) - descs[i])'],
  ['round((cants[i] * precs[i] - descs[i])', 'round((round(cants[i] * precs[i]) - descs[i])']]);

select pg_temp.cambiar('public.registrar_venta(bigint,jsonb,text,bigint,numeric,bigint)', array[
  ['faltantes integer', 'faltantes numeric'],
  ['v_faltan integer', 'v_faltan numeric'],
  ['v_cant integer;', 'v_cant numeric;'],
  ['v_baja integer;', 'v_baja numeric;'],
  ['v_cant := (it ->> ''cantidad'')::integer;', 'v_cant := public.cantidad_de((select x.unidad from public.productos x where x.id = (it ->> ''producto'')::bigint), it ->> ''cantidad'');'],
  ['v_cant < 1', 'v_cant <= 0'],
  ['v_total + v_precio * v_cant', 'v_total + round(v_precio * v_cant, 2)']], true);
revoke execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint) from public, anon;
grant execute on function public.registrar_venta(bigint, jsonb, text, bigint, numeric, bigint) to authenticated, service_role;

select pg_temp.cambiar('public.devolver_venta(bigint,jsonb,text,text)', array[
  ['v_cant integer;', 'v_cant numeric;'],
  ['v_queda integer;', 'v_queda numeric;'],
  ['v_cant := (it ->> ''cantidad'')::integer;', 'v_cant := public.cantidad_de((select x.unidad from public.venta_items x where x.id = (it ->> ''item'')::bigint), it ->> ''cantidad'');'],
  ['v_cant < 1', 'v_cant <= 0'],
  ['vi.nombre, v_queda, v_cant;', 'vi.nombre, public.texto_cantidad(v_queda, vi.unidad), public.texto_cantidad(v_cant, vi.unidad);']]);

select pg_temp.cambiar('public.registrar_compra(bigint,bigint,text,jsonb,jsonb)', array[
  ['v_cant integer;', 'v_cant numeric;'],
  ['v_cant := (it ->> ''cantidad'')::integer;', 'v_cant := public.cantidad_de((select x.unidad from public.productos x where x.id = (it ->> ''producto'')::bigint), it ->> ''cantidad'');'],
  ['v_cant < 1', 'v_cant <= 0']]);

select pg_temp.cambiar('public.anotar_perdida(public.productos,integer,text,text)', array[
  ['p_cantidad integer', 'p_cantidad numeric']], true);
revoke execute on function public.anotar_perdida(public.productos, numeric, text, text) from public, anon, authenticated;

select pg_temp.cambiar('public.registrar_perdida(bigint,integer,text,text)', array[
  ['p_cantidad integer', 'p_cantidad numeric'],
  ['RETURNS integer', 'RETURNS numeric'],
  ['if p_cantidad is null or p_cantidad < 1', 'p_cantidad := public.cantidad_de(p.unidad, p_cantidad::text);' || chr(10) || '  if p_cantidad is null or p_cantidad <= 0'],
  ['Decí cuántas unidades se perdieron', 'Decí cuánto se perdió'],
  ['p_tipo, p_cantidad, p.nombre)', 'p_tipo, public.texto_cantidad(p_cantidad, p.unidad), p.nombre)']], true);
revoke execute on function public.registrar_perdida(bigint, numeric, text, text) from public, anon;
grant execute on function public.registrar_perdida(bigint, numeric, text, text) to authenticated, service_role;

select pg_temp.cambiar('public.retirar_vencimiento(bigint,boolean,integer)', array[
  ['p_cantidad integer DEFAULT NULL::integer', 'p_cantidad numeric DEFAULT NULL::numeric'],
  ['v_cant integer;', 'v_cant numeric;'],
  ['v_cant := coalesce(p_cantidad, v.cantidad);', 'v_cant := public.cantidad_de((select x.unidad from public.productos x where x.id = v.producto_id), coalesce(p_cantidad, v.cantidad)::text);'],
  ['v_cant < 1', 'v_cant <= 0'],
  ['Decí cuántas unidades tiraste', 'Decí cuánto tiraste']], true);
revoke execute on function public.retirar_vencimiento(bigint, boolean, numeric) from public, anon;
grant execute on function public.retirar_vencimiento(bigint, boolean, numeric) to authenticated, service_role;

-- Pases entre sucursales.
select pg_temp.cambiar('public.mover_por_pase(bigint,integer,text)', array[['p_delta integer', 'p_delta numeric']], true);
revoke execute on function public.mover_por_pase(bigint, numeric, text) from public, anon, authenticated;
select pg_temp.cambiar('public.cancelar_pase(bigint,bigint)', array[['(i ->> ''cantidad'')::integer', '(i ->> ''cantidad'')::numeric']]);
select pg_temp.cambiar('public.recibir_pase(bigint,bigint)', array[['(i ->> ''cantidad'')::integer', '(i ->> ''cantidad'')::numeric']]);
select pg_temp.cambiar('public.despachar_items(public.pases,jsonb)', array[
  ['v_total := v_total + (i ->> ''cantidad'')::integer;', ''],
  ['v_total integer := 0;', 'v_total integer := public.bultos_de(p_items);'],
  ['(i ->> ''cantidad'')::integer', '(i ->> ''cantidad'')::numeric'],
  ['p.nombre, coalesce(p.stock, 0);', 'p.nombre, public.texto_cantidad(coalesce(p.stock, 0), p.unidad);']]);
select pg_temp.cambiar('public.items_de_pase(bigint,jsonb)', array[
  ['not between 1 and 99999', 'not between 0.001 and 99999'],
  ['sum((i ->> ''cantidad'')::integer)', 'sum((i ->> ''cantidad'')::numeric)'],
  ['''cantidad'', x.cantidad)', '''cantidad'', public.cantidad_de(p.unidad, x.cantidad::text), ''unidad'', p.unidad)']]);
select pg_temp.cambiar('public.despachar_pedido(bigint,bigint,jsonb,text)', array[['(select sum((i ->> ''cantidad'')::integer) from jsonb_array_elements(v_lista) i)', 'public.bultos_de(v_lista)']]);
select pg_temp.cambiar('public.enviar_mercaderia(bigint,bigint,jsonb,text)', array[['(select sum((i ->> ''cantidad'')::integer) from jsonb_array_elements(v_lista) i)', 'public.bultos_de(v_lista)']]);
select pg_temp.cambiar('public.pedir_mercaderia(bigint,bigint,jsonb,text)', array[['(select sum((i ->> ''cantidad'')::integer) from jsonb_array_elements(v_lista) i)', 'public.bultos_de(v_lista)']]);
select pg_temp.cambiar('public.copiar_producto(bigint,public.productos)', array[
  ['stock_minimo, color)', 'stock_minimo, color, unidad)'],
  ['p_producto.stock_minimo, p_producto.color)', 'p_producto.stock_minimo, p_producto.color, p_producto.unidad)']]);
select pg_temp.cambiar('public.mercaderia_de(bigint,bigint)', array[
  ['stock integer, exacto boolean', 'stock numeric, exacto boolean, unidad text'],
  ['end, p.modo = ''exacto''', 'end, p.modo = ''exacto'', p.unidad']], true);
revoke execute on function public.mercaderia_de(bigint, bigint) from public, anon;
grant execute on function public.mercaderia_de(bigint, bigint) to authenticated, service_role;
