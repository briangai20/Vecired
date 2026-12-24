import { importe } from "./peso";

// Las ventas del mostrador para Estadísticas, con las mismas reglas que la caja
// (resumen_ventas en la base): sin las anuladas, y cada devolución resta el día
// en que se hizo. Las reservas se cuentan aparte, en la pantalla.
type Item = { producto_id: number | null; nombre: string; cantidad: number; precio_unitario: number; unidad: string };
export type VentaLocal = { id: number; total: number; creada_en: string; cliente_id: number | null; items: Item[] };
export type DevolucionLocal = { id: number; total: number; creada_en: string; items: Item[] };

export type Movimiento = {
  en: string;
  total: number; // las devoluciones, en negativo
  venta: boolean; // false: devolución
  cliente: number | null;
  items: { productoId: number | null; nombre: string; cantidad: number; unidad: string; importe: number }[];
};

const itemsDe = (items: Item[], signo: 1 | -1) =>
  items.map((i) => ({ productoId: i.producto_id, nombre: i.nombre, unidad: i.unidad, cantidad: signo * Number(i.cantidad), importe: signo * importe(Number(i.precio_unitario), Number(i.cantidad)) }));

export const movimientosLocal = (ventas: VentaLocal[], devoluciones: DevolucionLocal[]): Movimiento[] => [
  ...ventas.map((v) => ({ en: v.creada_en, total: Number(v.total), venta: true, cliente: v.cliente_id, items: itemsDe(v.items, 1) })),
  ...devoluciones.map((d) => ({ en: d.creada_en, total: -Number(d.total), venta: false, cliente: null, items: itemsDe(d.items, -1) })),
];

export function resumenLocal(ms: Movimiento[]) {
  return {
    ingresos: Math.round(ms.reduce((t, m) => t + m.total, 0) * 100) / 100,
    ventas: ms.filter((m) => m.venta).length,
    clientes: new Set(ms.flatMap((m) => (m.cliente != null ? [m.cliente] : []))).size,
    cantidades: ms.flatMap((m) => m.items.map((i) => ({ cantidad: i.cantidad, unidad: i.unidad }))),
  };
}

// Clientes con más de una compra en el mostrador.
export function volvieronLocal(ms: Movimiento[]) {
  const veces = new Map<number, number>();
  for (const m of ms) if (m.venta && m.cliente != null) veces.set(m.cliente, (veces.get(m.cliente) ?? 0) + 1);
  return [...veces.values()].filter((n) => n > 1).length;
}
