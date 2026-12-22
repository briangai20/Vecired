-- Historial de pedidos a proveedores (2026-12-21).
--
-- Hasta ahora el "Ya lo pedí" de Qué reponer era uno por proveedor y la
-- pantalla lo dejaba de mostrar al cargar la compra. Ahora cada pedido queda
-- guardado: al cargar una compra de ese proveedor se marca "recibido" y queda
-- ligado a esa compra (para comparar lo que llegó con lo pedido); si pasan 3
-- semanas sin compra y se pide de nuevo, el viejo queda como "no llegó".
-- También se guarda cuánto se estimaba gastar (con el último precio de compra).

alter table public.pedidos_proveedor
  add column estado text not null default 'pedido' check (estado in ('pedido', 'recibido', 'vencido')),
  add column compra_id bigint references public.compras (id) on delete set null,
  add column recibido_en timestamptz,
  add column costo_estimado numeric(14, 2) check (costo_estimado >= 0);

-- Uno abierto por proveedor (antes, uno y punto).
alter table public.pedidos_proveedor drop constraint pedidos_proveedor_uno;
create unique index pedidos_proveedor_abierto on public.pedidos_proveedor (comercio_id, proveedor_id) nulls not distinct where estado = 'pedido';
create index on public.pedidos_proveedor (comercio_id, creado_en desc);
create index on public.pedidos_proveedor (compra_id) where compra_id is not null;

-- Los que ya están: si después se cargó una compra de ese proveedor, quedan
-- recibidos con la primera compra posterior (como los tomaba la pantalla).
update public.pedidos_proveedor pp
set (estado, compra_id, recibido_en) = (
  select 'recibido', c.id, c.creada_en from public.compras c
  where c.comercio_id = pp.comercio_id and c.proveedor_id is not distinct from pp.proveedor_id and c.creada_en >= pp.creado_en
  order by c.creada_en limit 1
)
where exists (
  select 1 from public.compras c
  where c.comercio_id = pp.comercio_id and c.proveedor_id is not distinct from pp.proveedor_id and c.creada_en >= pp.creado_en
);
update public.pedidos_proveedor set estado = 'vencido' where estado = 'pedido' and creado_en < now() - interval '21 days';

-- Al cargar una compra, los pedidos abiertos de ese proveedor quedan recibidos con ella.
create function public.recibir_pedidos()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform set_config('vecired.pedidos', 'compra', true);
  update public.pedidos_proveedor
  set estado = 'recibido', compra_id = new.id, recibido_en = new.creada_en
  where comercio_id = new.comercio_id and proveedor_id is not distinct from new.proveedor_id and estado = 'pedido';
  perform set_config('vecired.pedidos', '', true);
  return new;
end;
$$;
revoke execute on function public.recibir_pedidos() from public, anon, authenticated;
create trigger recibir_pedidos after insert on public.compras
  for each row execute function public.recibir_pedidos();

-- Desde la pantalla solo se puede pasar un pedido a "vencido" (lo recibido lo marca la compra).
create function public.controlar_pedido()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Lo marca la compra al cargarse (recibir_pedidos).
  if coalesce(current_setting('vecired.pedidos', true), '') = 'compra' then
    return new;
  end if;
  if (select auth.uid()) is not null and new.estado is distinct from old.estado and not (old.estado = 'pedido' and new.estado = 'vencido') then
    raise exception 'Ese pedido ya no se puede cambiar';
  end if;
  if (select auth.uid()) is not null and old.estado <> 'pedido' and (new.items is distinct from old.items or new.creado_en is distinct from old.creado_en) then
    raise exception 'Ese pedido ya llegó o venció: no se puede cambiar';
  end if;
  return new;
end;
$$;
revoke execute on function public.controlar_pedido() from public, anon, authenticated;
create trigger controlar_pedido before update on public.pedidos_proveedor
  for each row execute function public.controlar_pedido();

-- Borrar ("Desmarcar"), solo un pedido abierto: el historial no se toca.
drop policy "pedidos_proveedor: desmarcar" on public.pedidos_proveedor;
create policy "pedidos_proveedor: desmarcar" on public.pedidos_proveedor for delete to authenticated
  using (public.puede_en(comercio_id, 'productos') and estado = 'pedido');

revoke insert, update on public.pedidos_proveedor from authenticated;
grant insert (comercio_id, proveedor_id, items, creado_en, costo_estimado) on public.pedidos_proveedor to authenticated;
grant update (items, creado_en, costo_estimado, estado) on public.pedidos_proveedor to authenticated;
