import { plataExacta } from "@/lib/formato";
import { nombreMedio } from "./gestion";
import { cantidadDe, importe, redondear3 } from "./peso";
import { COLUMNAS, cortar, dosPuntas, type AnchoRollo, type Renglon } from "./ticket";

// Pedidos para llevar y con envío (supabase/65_pedidos_y_envios.sql). En la
// base y en el código son "encargos", para no confundirlos con los pedidos a
// proveedores. Acá, lo que se puede probar sin pantalla ni base.

export type EstadoEncargo = "anotado" | "listo" | "en_camino" | "entregado" | "cancelado";
export type ItemEncargo = { producto: number | null; nombre: string; cantidad: number; precio: number; unidad?: string };
export type Encargo = {
  id: number;
  numero: number;
  tipo: "retira" | "envio";
  estado: EstadoEncargo;
  nombre: string;
  telefono: string | null;
  direccion: string | null;
  cliente: number | null;
  para: string | null; // ISO; null: lo antes posible
  nota: string | null;
  items: ItemEncargo[];
  total: number;
  lista: number | null;
  medio: string | null;
  pagaCon: number | null;
  repartidor: string | null;
  cobrado: boolean;
  creado: string;
  salio: string | null;
  terminado: string | null;
};

// El renglón del costo de envío: un ítem más, sin producto.
export const ENVIO = "Envío";
export const esEnvio = (i: { producto?: unknown; nombre: string }) => !i.producto && i.nombre === ENVIO;

const ZONA = { timeZone: "America/Argentina/Buenos_Aires" } as const;
const dia = (d: Date) => d.toLocaleDateString("en-CA", ZONA);
const hora = (d: Date) => d.toLocaleTimeString("es-AR", { ...ZONA, hour: "numeric", minute: "2-digit", hourCycle: "h23" });

// "lo antes posible", "hoy 21:00", "mañana 13:30" o "sáb 26/12 20:00".
export function paraCuando(para: string | null, ahora = new Date()) {
  if (!para) return "lo antes posible";
  const d = new Date(para);
  if (dia(d) === dia(ahora)) return `hoy ${hora(d)}`;
  if (dia(d) === dia(new Date(ahora.getTime() + 86_400_000))) return `mañana ${hora(d)}`;
  return `${d.toLocaleDateString("es-AR", { ...ZONA, weekday: "short" }).replace(".", "")} ${d.toLocaleDateString("es-AR", { ...ZONA, day: "numeric", month: "numeric" })} ${hora(d)}`;
}

// Lo que se escribe en el campo de fecha y hora (hora argentina), de ida y de vuelta.
export const aCampo = (para: string | null) => {
  if (!para) return "";
  const d = new Date(para);
  return `${dia(d)}T${hora(d).padStart(5, "0")}`;
};
export const deCampo = (v: string) => (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00-03:00` : null);

export const abierto = (e: Pick<Encargo, "estado">) => e.estado !== "entregado" && e.estado !== "cancelado";

// Pasado de hora: ya tendría que haber salido (o lleva 45 minutos sin hora puesta).
export const SIN_HORA = 45;
export function demorado(e: Pick<Encargo, "estado" | "para" | "creado">, ahora = new Date()) {
  if (!abierto(e)) return false;
  const limite = e.para ? new Date(e.para).getTime() : new Date(e.creado).getTime() + SIN_HORA * 60_000;
  return ahora.getTime() > limite;
}

// Primero lo que hay que entregar antes. "Lo antes posible" cuenta desde que se anotó.
export const ordenar = <T extends Pick<Encargo, "para" | "creado" | "numero">>(l: T[]) =>
  [...l].sort((a, b) => new Date(a.para ?? a.creado).getTime() - new Date(b.para ?? b.creado).getTime() || a.numero - b.numero);

// Cuánto vuelto hay que llevar (null: no hace falta, o no dijo con cuánto paga).
export const vueltoParaLlevar = (e: Pick<Encargo, "cobrado" | "medio" | "pagaCon" | "total">) =>
  !e.cobrado && e.medio === "efectivo" && e.pagaCon != null && e.pagaCon > e.total ? Math.round((e.pagaCon - e.total) * 100) / 100 : null;

// Lo que cada repartidor tiene en la calle y el efectivo que tiene que traer.
export function enLaCalle(l: Encargo[]) {
  const por = new Map<string, { repartidor: string; pedidos: number; efectivo: number }>();
  for (const e of l) {
    if (e.estado !== "en_camino") continue;
    const nombre = e.repartidor?.trim() || "Sin nombre";
    const clave = nombre.toLocaleLowerCase("es");
    const x = por.get(clave) ?? { repartidor: nombre, pedidos: 0, efectivo: 0 };
    x.pedidos++;
    if (!e.cobrado && (e.medio ?? "efectivo") === "efectivo") x.efectivo = Math.round((x.efectivo + e.total) * 100) / 100;
    por.set(clave, x);
  }
  return [...por.values()].sort((a, b) => a.repartidor.localeCompare(b.repartidor, "es"));
}

// Cuánto de cada producto está prometido en pedidos sin cobrar (al cobrar ya baja del stock).
export function comprometido(l: { cobrado: boolean; estado: EstadoEncargo; items: ItemEncargo[] }[]) {
  const n: Record<number, number> = {};
  for (const e of l) {
    if (e.cobrado || !abierto(e)) continue;
    for (const i of e.items) if (i.producto) n[i.producto] = redondear3((n[i.producto] ?? 0) + i.cantidad);
  }
  return n;
}

const detalle = (e: Pick<Encargo, "items">) => e.items.map((i) => `• ${esEnvio(i) ? ENVIO : cantidadDe(i.cantidad, i.unidad, i.nombre)}: ${plataExacta(importe(i.precio, i.cantidad))}`).join("\n");

// El mensaje de WhatsApp según cómo va el pedido.
export function mensajeEncargo(e: Encargo, comercio: string, ahora = new Date()) {
  const hola = `¡Hola ${e.nombre.split(" ")[0]}! `;
  if (e.estado === "en_camino") return `${hola}Tu pedido de ${comercio} ya salió para ${e.direccion}.${e.cobrado ? "" : ` Son ${plataExacta(e.total)}.`}`;
  if (e.estado === "listo") {
    const cuanto = e.cobrado ? "" : ` Son ${plataExacta(e.total)}.`;
    return e.tipo === "retira" ? `${hola}Tu pedido de ${comercio} ya está listo para retirar.${cuanto}` : `${hola}Tu pedido de ${comercio} ya está listo y sale en un rato.${cuanto}`;
  }
  return (
    `${hola}Anotamos tu pedido en ${comercio}:\n${detalle(e)}\nTotal: ${plataExacta(e.total)}${e.cobrado ? " (pagado)" : ""}\n` +
    `${e.tipo === "envio" ? `Va a ${e.direccion}` : "Lo pasás a buscar"}, ${paraCuando(e.para, ahora)}.\n¡Gracias!`
  );
}

// La comanda: para preparar y para el que reparte. Lo importante va grande.
export function renglonesEncargo(e: Encargo, comercio: string, ancho: AnchoRollo, ahora = new Date()): Renglon[] {
  const n = COLUMNAS[ancho];
  const r: Renglon[] = [];
  const poner = (textos: string[], estilo: Omit<Renglon, "texto"> = {}) => textos.forEach((texto) => r.push({ texto, ...estilo }));
  const raya = () => r.push({ texto: "-".repeat(n) });
  poner(cortar(comercio, n), { centro: true });
  poner(cortar(`Pedido ${e.numero}`, n / 2), { centro: true, negrita: true, grande: true });
  poner(cortar(e.tipo === "envio" ? "CON ENVÍO" : "LO PASA A BUSCAR", n), { centro: true, negrita: true });
  poner(cortar(`Para: ${paraCuando(e.para, ahora)}`, n), { centro: true, negrita: true });
  raya();
  poner(cortar(e.nombre, n), { negrita: true });
  if (e.direccion) poner(cortar(e.direccion, n), { negrita: true });
  if (e.telefono) poner(cortar(`Tel. ${e.telefono}`, n));
  if (e.nota) poner(cortar(`Nota: ${e.nota}`, n), { negrita: true });
  raya();
  for (const i of e.items) poner(dosPuntas(esEnvio(i) ? ENVIO : cantidadDe(i.cantidad, i.unidad, i.nombre), plataExacta(importe(i.precio, i.cantidad)), n));
  raya();
  poner(dosPuntas("TOTAL", plataExacta(e.total), n / 2), { negrita: true, grande: true });
  if (e.cobrado) poner(["YA ESTÁ PAGADO"], { centro: true, negrita: true });
  else {
    if (e.medio) poner(dosPuntas("Paga con", nombreMedio(e.medio), n));
    const vuelto = vueltoParaLlevar(e);
    if (vuelto) poner(dosPuntas(`Llevar vuelto (paga con ${plataExacta(e.pagaCon)})`, plataExacta(vuelto), n), { negrita: true });
  }
  return r;
}
