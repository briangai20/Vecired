-- Índices para las columnas que apuntan a un usuario (2026-12-05).
--
-- Sin índice, borrar una cuenta obliga a recorrer estas tablas enteras para
-- poner en null quién hizo cada cosa. Parciales: solo los renglones con autor.

create index if not exists caja_cierres_autor on public.caja_cierres (autor_id) where autor_id is not null;
create index if not exists caja_movimientos_autor on public.caja_movimientos (autor_id) where autor_id is not null;
create index if not exists compras_autor on public.compras (autor_id) where autor_id is not null;
create index if not exists cuenta_movimientos_autor on public.cuenta_movimientos (autor_id) where autor_id is not null;
create index if not exists mensajes_autor on public.mensajes (autor_id) where autor_id is not null;
create index if not exists stock_movimientos_autor on public.stock_movimientos (autor_id) where autor_id is not null;
create index if not exists tareas_hechas_hecha_por on public.tareas_hechas (hecha_por) where hecha_por is not null;
create index if not exists ventas_anulada_por on public.ventas (anulada_por) where anulada_por is not null;
create index if not exists ventas_autor on public.ventas (autor_id) where autor_id is not null;
