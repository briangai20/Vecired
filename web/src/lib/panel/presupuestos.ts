import { plataExacta } from "@/lib/formato";
import { nombreMedio } from "./gestion";
import { cantidadDe, importe } from "./peso";

// Presupuestos (supabase/69_presupuestos_y_horario_del_equipo.sql): se arman en
// el mostrador y salen con el logo y los datos del comercio. Acá, lo que se
// puede probar sin pantalla ni base.

export type ItemPresupuesto = { producto?: number | null; nombre: string; cantidad: number; precio: number; unidad?: string };
export type Presupuesto = {
  id: number;
  numero: number;
  enlace: string;
  nombre: string | null;
  telefono: string | null;
  cliente: number | null;
  nota: string | null;
  items: ItemPresupuesto[];
  subtotal: number;
  total: number;
  medio: string | null;
  lista: number | null;
  vence: string; // AAAA-MM-DD, inclusive
  fecha: string; // ISO: cuándo se hizo o se cambió por última vez
  cancelado: boolean;
  venta: number | null; // número de la venta, si se vendió
};

// Lo que hace falta para mostrarlo: lo usan el panel, el PDF y el enlace del cliente.
export type DatosPresupuesto = Pick<Presupuesto, "numero" | "nombre" | "nota" | "items" | "subtotal" | "total" | "medio" | "vence" | "fecha"> & {
  comercio: { nombre: string; rubro?: string | null; direccion: string | null; whatsapp: string | null; logo: string | null };
};

export type EstadoPresupuesto = "vigente" | "vencido" | "vendido" | "cancelado";
export const NOMBRE_ESTADO: Record<EstadoPresupuesto, string> = { vigente: "Vigente", vencido: "Vencido", vendido: "Vendido", cancelado: "Cancelado" };
export const estadoPresupuesto = (p: Pick<Presupuesto, "venta" | "cancelado" | "vence">, hoy: string): EstadoPresupuesto =>
  p.venta != null ? "vendido" : p.cancelado ? "cancelado" : p.vence < hoy ? "vencido" : "vigente";

export const numeroPresupuesto = (n: number) => String(n).padStart(5, "0");
// "2026-12-31" -> "31/12/2026"
export const fechaVence = (v: string) => v.split("-").reverse().join("/");
export const fechaHecho = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric" });

// Con promos que dependen de cómo paga, el total vale solo para ese medio.
export const aclaracionMedio = (p: Pick<Presupuesto, "subtotal" | "total" | "medio">) => (p.total < p.subtotal && p.medio ? `Precio pagando con ${nombreMedio(p.medio).toLowerCase()}` : null);

const EN_MENSAJE = 15; // renglones que entran en el mensaje sin hacerlo eterno

export function mensajePresupuesto(p: Pick<Presupuesto, "numero" | "nombre" | "nota" | "items" | "subtotal" | "total" | "medio" | "vence">, comercio: string, enlace: string) {
  const renglones = p.items.slice(0, EN_MENSAJE).map((i) => `• ${cantidadDe(i.cantidad, i.unidad, i.nombre)}: ${plataExacta(importe(i.precio, i.cantidad))}`);
  if (p.items.length > EN_MENSAJE) renglones.push(`• y ${p.items.length - EN_MENSAJE} más`);
  const aclara = aclaracionMedio(p);
  return [
    `¡Hola${p.nombre ? ` ${p.nombre.split(" ")[0]}` : ""}! Te paso el presupuesto N.º ${numeroPresupuesto(p.numero)} de ${comercio}:`,
    ...renglones,
    p.total < p.subtotal ? `Descuentos: −${plataExacta(p.subtotal - p.total)}` : null,
    `*Total: ${plataExacta(p.total)}*${aclara ? ` (${aclara.toLowerCase()})` : ""}`,
    `Vale hasta el ${fechaVence(p.vence)}.`,
    p.nota,
    `Miralo completo acá: ${enlace}`,
  ]
    .filter(Boolean)
    .join("\n");
}
