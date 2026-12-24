import type { Database } from "@/lib/supabase/tipos";
import type { ItemPresupuesto, Presupuesto } from "./presupuestos";

export const COLUMNAS_PRESUPUESTO =
  "id, numero, enlace, nombre, telefono, cliente_id, nota, items, subtotal, total, medio, lista_id, vence, cancelado_en, actualizado_en, venta:ventas(numero, anulada_en)" as const;

type Fila = Omit<Database["public"]["Tables"]["presupuestos"]["Row"], "comercio_id" | "autor_id" | "creado_en" | "venta_id"> & { venta: { numero: number; anulada_en: string | null } | null };

export const itemsDe = (items: unknown): ItemPresupuesto[] => ((items ?? []) as ItemPresupuesto[]).map((i) => ({ ...i, cantidad: Number(i.cantidad), precio: Number(i.precio) }));

// De la fila de la base a lo que usan las pantallas.
export const aPresupuesto = (f: Fila): Presupuesto => ({
  id: f.id,
  numero: f.numero,
  enlace: f.enlace,
  nombre: f.nombre,
  telefono: f.telefono,
  cliente: f.cliente_id,
  nota: f.nota,
  items: itemsDe(f.items),
  subtotal: Number(f.subtotal),
  total: Number(f.total),
  medio: f.medio,
  lista: f.lista_id,
  vence: f.vence,
  fecha: f.actualizado_en,
  cancelado: f.cancelado_en != null,
  venta: f.venta && !f.venta.anulada_en ? f.venta.numero : null, // si la venta se anuló, se puede volver a vender
});
