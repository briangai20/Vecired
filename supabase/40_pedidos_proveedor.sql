-- "Ya lo pedí" en Qué reponer, guardado en la base: así lo ve todo el equipo
-- del comercio, desde cualquier compu o celular (antes quedaba solo en el
-- equipo donde se marcó). Uno por proveedor (o "sin proveedor"): marcarlo de
-- nuevo lo reemplaza. La pantalla lo deja de mostrar cuando se carga una compra
-- de ese proveedor o a las 3 semanas (lib/panel/pedidos.ts).

create table public.pedidos_proveedor (
  id bigint generated always as identity primary key,
  comercio_id bigint not null references public.comercios (id) on delete cascade,
  proveedor_id bigint references public.proveedores (id) on delete cascade,
  -- producto → cuánto se pidió: {"12": 6, "40": 24}
  items jsonb not null default '{}' check (jsonb_typeof(items) = 'object' and length(items::text) <= 20000),
  autor_id uuid default auth.uid() references auth.users (id) on delete set null,
  creado_en timestamptz not null default now(),
  -- Uno solo por proveedor; el "sin proveedor" (null) también cuenta como uno.
  constraint pedidos_proveedor_uno unique nulls not distinct (comercio_id, proveedor_id)
);
create index on public.pedidos_proveedor (proveedor_id) where proveedor_id is not null;
create index on public.pedidos_proveedor (autor_id) where autor_id is not null;

alter table public.pedidos_proveedor enable row level security;

-- El proveedor tiene que ser del mismo comercio.
create policy "pedidos_proveedor: ver" on public.pedidos_proveedor for select to authenticated
  using (public.puede_en(comercio_id, 'productos'));
create policy "pedidos_proveedor: anotar" on public.pedidos_proveedor for insert to authenticated
  with check (
    public.puede_en(comercio_id, 'productos')
    and (proveedor_id is null or exists (select 1 from public.proveedores p where p.id = proveedor_id and p.comercio_id = pedidos_proveedor.comercio_id))
  );
create policy "pedidos_proveedor: cambiar" on public.pedidos_proveedor for update to authenticated
  using (public.puede_en(comercio_id, 'productos'))
  with check (
    public.puede_en(comercio_id, 'productos')
    and (proveedor_id is null or exists (select 1 from public.proveedores p where p.id = proveedor_id and p.comercio_id = pedidos_proveedor.comercio_id))
  );
create policy "pedidos_proveedor: desmarcar" on public.pedidos_proveedor for delete to authenticated
  using (public.puede_en(comercio_id, 'productos'));

revoke all on public.pedidos_proveedor from anon;
