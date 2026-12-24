import { redondear3 } from "./peso";

// Sucursales: totales de todos los locales, el mismo producto en cada local y
// la lista de un pase de mercadería. Probado en sucursales.test.ts.

// Las sucursales suelen llamarse igual que el comercio: con la dirección se
// sabe de cuál se habla. Igual que nombre_local en la base (supabase/69).
export const nombreLocal = (l: { nombre: string; direccion?: string | null }) => (l.direccion ? `${l.nombre} (${l.direccion})` : l.nombre);

export type NumerosLocal = {
  id: number;
  nombre: string;
  ventasHoy: number;
  ventasMes: number;
  mercaderia: number; // a costo de compra
  bajoMinimo: number;
  reservas: number; // pendientes
};

export function totalesLocales(locales: NumerosLocal[]) {
  const suma = (k: "ventasHoy" | "ventasMes" | "mercaderia" | "bajoMinimo" | "reservas") => locales.reduce((t, l) => t + l[k], 0);
  const ventasMes = suma("ventasMes");
  return {
    ventasHoy: suma("ventasHoy"),
    ventasMes,
    mercaderia: suma("mercaderia"),
    bajoMinimo: suma("bajoMinimo"),
    reservas: suma("reservas"),
    // Qué parte de la venta del mes hace cada local (para la barra).
    parte: new Map(locales.map((l) => [l.id, ventasMes > 0 ? Math.round((l.ventasMes / ventasMes) * 100) : 0])),
  };
}

// El mismo producto en otro local: por código o por nombre, medida y color
// (igual que la base en supabase/50_sucursales.sql).
export type ProductoLocal = { id: number; comercio_id: number; nombre: string; codigo: string | null; medida: string | null; color: string | null; stock: number | null; modo: string; unidad?: string };
const limpio = (s: string | null) => (s ?? "").trim().toLowerCase();
export const claveProducto = (p: Pick<ProductoLocal, "nombre" | "codigo" | "medida" | "color">) =>
  limpio(p.codigo) ? `c:${limpio(p.codigo)}` : `n:${limpio(p.nombre)}|${limpio(p.medida)}|${limpio(p.color)}`;

export function stockPorLocal(productos: ProductoLocal[], locales: { id: number }[]) {
  const grupos = new Map<string, { nombre: string; unidad?: string; porLocal: Map<number, number | null>; total: number }>();
  for (const p of productos) {
    const k = claveProducto(p);
    const g = grupos.get(k) ?? { nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "), unidad: p.unidad, porLocal: new Map(), total: 0 };
    const s = p.modo === "exacto" ? (p.stock ?? 0) : null;
    const antes = g.porLocal.get(p.comercio_id);
    g.porLocal.set(p.comercio_id, s == null ? (antes ?? null) : redondear3((antes ?? 0) + s));
    g.total = redondear3(g.total + (s ?? 0));
    grupos.set(k, g);
  }
  return [...grupos.values()]
    .map((g) => ({ nombre: g.nombre, unidad: g.unidad, total: g.total, locales: locales.map((l) => ({ id: l.id, stock: g.porLocal.has(l.id) ? g.porLocal.get(l.id)! : undefined })) }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

// Lista del pase: suma lo repetido y avisa si se pasa más de lo que hay.
export type ItemPase = { producto: number; nombre: string; cantidad: number; stock: number | null; unidad?: string };
export function sumarAlPase(lista: ItemPase[], item: ItemPase): ItemPase[] {
  const i = lista.findIndex((x) => x.producto === item.producto);
  if (i < 0) return [...lista, item];
  return lista.map((x, j) => (j === i ? { ...x, cantidad: redondear3(x.cantidad + item.cantidad) } : x));
}
export const faltaStock = (it: ItemPase) => it.stock != null && it.cantidad > it.stock;
