import type { Database } from "@/lib/supabase/tipos";
import type { Encargo, ItemEncargo } from "./encargos";

export const COLUMNAS_ENCARGO =
  "id, numero, tipo, estado, nombre, telefono, direccion, cliente_id, para, nota, items, total, lista_id, medio, paga_con, repartidor, venta_id, creado_en, salio_en, terminado_en" as const;

type Fila = Omit<Database["public"]["Tables"]["encargos"]["Row"], "comercio_id" | "autor_id" | "actualizado_en">;

// De la fila de la base a lo que usan las pantallas.
export const aEncargo = (f: Fila): Encargo => ({
  id: f.id,
  numero: f.numero,
  tipo: f.tipo,
  estado: f.estado,
  nombre: f.nombre,
  telefono: f.telefono,
  direccion: f.direccion,
  cliente: f.cliente_id,
  para: f.para,
  nota: f.nota,
  items: (f.items as unknown as ItemEncargo[]).map((i) => ({ ...i, cantidad: Number(i.cantidad), precio: Number(i.precio) })),
  total: Number(f.total),
  lista: f.lista_id,
  medio: f.medio,
  pagaCon: f.paga_con == null ? null : Number(f.paga_con),
  repartidor: f.repartidor,
  cobrado: f.venta_id != null,
  creado: f.creado_en,
  salio: f.salio_en,
  terminado: f.terminado_en,
});
