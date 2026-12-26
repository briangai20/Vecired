// Cuentas de las devoluciones de una venta del mostrador (la devolución la
// hace la base: devolver_venta en supabase/35_devoluciones.sql). Están acá para
// probarlas (devoluciones.test.ts).

import { plataExacta } from "@/lib/formato";
import { cantidadDe, importe, redondear3, vaSuelto } from "./peso";

type ItemVendido = { id: number; cantidad: number; precio_unitario: number | string; unidad?: string };
type ItemDevuelto = { venta_item_id: number; cantidad: number };

// Cuánto de cada renglón de la venta queda por devolver.
export function quedanPorDevolver(items: ItemVendido[], devueltos: ItemDevuelto[]) {
  const ya = new Map<number, number>();
  for (const d of devueltos) ya.set(d.venta_item_id, (ya.get(d.venta_item_id) ?? 0) + d.cantidad);
  return new Map(items.map((i) => [i.id, Math.max(0, redondear3(i.cantidad - (ya.get(i.id) ?? 0)))]));
}

// La plata a devolver por lo elegido (renglón → unidades), sin pasarse de lo que queda.
export function totalADevolver(items: ItemVendido[], elegidos: Record<number, number>, quedan?: Map<number, number>) {
  let t = 0;
  for (const i of items) {
    const n = Math.min(Math.max(0, vaSuelto(i.unidad) ? redondear3(elegidos[i.id] ?? 0) : Math.floor(elegidos[i.id] ?? 0)), quedan?.get(i.id) ?? i.cantidad);
    t += n * Number(i.precio_unitario);
  }
  return Math.round(t * 100) / 100;
}

// Un cambio: cuánto sale lo que se lleva y la diferencia (positiva: la paga el cliente).
export function cuentaCambio(devuelto: number, nuevos: { precio: number; cantidad: number }[]) {
  const nuevo = Math.round(nuevos.reduce((t, n) => t + importe(Number.isFinite(n.precio) ? n.precio : 0, n.cantidad), 0) * 100) / 100;
  return { nuevo, diferencia: Math.round((nuevo - devuelto) * 100) / 100 };
}

// Cómo se devuelve la plata. Lo fiado vuelve siempre a la cuenta del cliente;
// si la venta no tiene cliente, no se puede mandar a la cuenta.
// Cobrada con Mercado Pago, el primero es por ahí mismo: sobran tarjeta y QR.
export function mediosDevolucion(venta: { medio_pago: string; cliente: boolean; mp?: boolean }) {
  if (venta.medio_pago === "fiado") return ["cuenta"];
  if (venta.mp) return [venta.medio_pago, "efectivo", "transferencia", ...(venta.cliente ? ["cuenta"] : [])];
  const caja = ["efectivo", "transferencia", "debito", "credito", "qr"];
  const primero = caja.includes(venta.medio_pago) ? [venta.medio_pago] : [];
  return [...primero, ...caja.filter((m) => m !== venta.medio_pago), ...(venta.cliente ? ["cuenta"] : [])];
}

// El aviso de una devolución para mandarle al cliente por WhatsApp.
// medio: el medio de la devolución ("cuenta" si se descontó de lo que debe).
export function textoDevolucion(d: {
  comercio: string;
  numero: number;
  fecha: string;
  medio: string;
  nombreMedio: string;
  mp?: "pendiente" | "devuelta" | "aparte" | null; // si es por Mercado Pago, cómo va
  items: { nombre: string; cantidad: number; precio_unitario: number | string; unidad?: string }[];
  total: number | string;
  motivo?: string | null;
}) {
  return [
    `*${d.comercio}*`,
    `Devolución de la compra N.º ${String(d.numero).padStart(5, "0")} · ${d.fecha}`,
    "",
    ...d.items.map((i) => `• ${cantidadDe(i.cantidad, i.unidad, i.nombre)}: ${plataExacta(i.cantidad * Number(i.precio_unitario))}`),
    "",
    `Total devuelto: *${plataExacta(Number(d.total))}*`,
    d.medio === "cuenta" ? "Se descontó de tu cuenta." : d.mp === "devuelta" ? "Te lo devolvimos por Mercado Pago, al medio con que pagaste." : d.mp === "pendiente" ? "Te lo vamos a devolver por Mercado Pago." : d.mp === "aparte" ? "Ya te lo devolvimos." : `Te lo devolvimos en ${d.nombreMedio.toLowerCase()}.`,
    ...(d.motivo ? [`Motivo: ${d.motivo}`] : []),
    "",
    "¡Gracias!",
  ].join("\n");
}
