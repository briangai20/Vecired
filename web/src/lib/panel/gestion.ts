// Piezas compartidas de la gestión del comercio (mostrador, caja, fiado,
// reponer, tareas). Sin nada del servidor: lo usan páginas y componentes.

import { numeroWhatsapp } from "@/lib/whatsapp";

export type Medio = "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro";
export const MEDIOS: { v: Medio; t: string; icono: string }[] = [
  { v: "efectivo", t: "Efectivo", icono: "💵" },
  { v: "transferencia", t: "Transferencia", icono: "🏦" },
  { v: "debito", t: "Débito", icono: "💳" },
  { v: "credito", t: "Crédito", icono: "💳" },
  { v: "qr", t: "QR", icono: "📱" },
  { v: "otro", t: "Otro", icono: "•" },
];
// Para elegir al cobrar o pagar. "Otro" ya no se ofrece (no decía qué era); queda
// en MEDIOS solo para mostrar bien las ventas viejas que lo usaron.
export const MEDIOS_PARA_ELEGIR = MEDIOS.filter((m) => m.v !== "otro");
export const nombreMedio = (m: string) => (m === "fiado" ? "Cuenta corriente" : (MEDIOS.find((x) => x.v === m)?.t ?? m));

// ---------------------------------------------------------------------
// Reponer
// ---------------------------------------------------------------------
export type ProductoStock = { stock: number | null; stock_minimo: number | null; modo: string };
// Bajo el mínimo (o terminado, si no tiene mínimo). Solo los de cantidad exacta.
export const hayQueReponer = (p: ProductoStock) => p.modo === "exacto" && (p.stock ?? 0) <= (p.stock_minimo ?? 0);
// Cuánto pedir: hasta llegar al doble del mínimo (al menos 1).
export const cuantoPedir = (p: ProductoStock) => Math.max((p.stock_minimo ?? 0) * 2 - (p.stock ?? 0), 1);

// ---------------------------------------------------------------------
// Días y tareas
// ---------------------------------------------------------------------
export const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const DIAS_PLURAL = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];
export const LUN_SAB = [1, 2, 3, 4, 5, 6];
export const TODOS = [0, 1, 2, 3, 4, 5, 6];

export function textoDias(dias: number[]) {
  const d = [...new Set(dias)].sort();
  if (d.length === 7) return "Todos los días";
  if (d.length === 6 && !d.includes(0)) return "De lunes a sábado";
  if (d.length === 5 && !d.includes(0) && !d.includes(6)) return "De lunes a viernes";
  if (!d.length) return "Ningún día";
  const nombres = d.map((x) => DIAS_PLURAL[x]);
  return "Los " + (nombres.length > 1 ? nombres.slice(0, -1).join(", ") + " y " + nombres.at(-1) : nombres[0]);
}

export const MOMENTOS = { abrir: "Al abrir", dia: "Durante el día", cerrar: "Al cerrar" } as const;
export type Momento = keyof typeof MOMENTOS;
export type RolTarea = "dueno" | "encargado" | "empleado";
export const NOMBRE_ROL_TAREA: Record<RolTarea, string> = { dueno: "Dueño", encargado: "Encargado", empleado: "Empleado" };

export type TareaFija = { id: number; texto: string; momento: Momento; dias: number[] | null; dia_mes: number | null; rol: RolTarea | null; activa: boolean };

// Hoy (en la Argentina): día de la semana, del mes y fecha AAAA-MM-DD.
export function hoyAR(ahora = new Date()) {
  const f = new Date(ahora.toLocaleString("en-US", { timeZone: "America/Argentina/Buenos_Aires" }));
  const fecha = `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
  const ultimoDelMes = new Date(f.getFullYear(), f.getMonth() + 1, 0).getDate();
  return { semana: f.getDay(), mes: f.getDate(), fecha, ultimoDelMes };
}

// ¿Toca hoy? Las de "día 31" en un mes de 30 tocan el último día.
export function tocaHoy(t: TareaFija, h = hoyAR()) {
  if (!t.activa) return false;
  if (t.dia_mes) return Math.min(t.dia_mes, h.ultimoDelMes) === h.mes;
  return (t.dias ?? []).includes(h.semana);
}

export const frecuencia = (t: Pick<TareaFija, "dias" | "dia_mes">) => (t.dia_mes ? `El ${t.dia_mes} de cada mes` : textoDias(t.dias ?? []));

// Tareas sugeridas para empezar (el comerciante elige cuáles sumar).
export const SUGERIDAS: { texto: string; momento: Momento; dias?: number[]; dia_mes?: number; rol?: RolTarea }[] = [
  { texto: "Limpiar el mostrador y la vidriera", momento: "abrir", dias: LUN_SAB },
  { texto: "Contar el cambio de la caja", momento: "abrir", dias: LUN_SAB, rol: "encargado" },
  { texto: "Revisar los mensajes y las reservas de VeciRed", momento: "abrir", dias: LUN_SAB },
  { texto: "Revisar que los precios de las etiquetas estén bien", momento: "abrir", dias: [1] },
  { texto: "Reponer en los estantes lo que se vendió", momento: "dia", dias: LUN_SAB },
  { texto: "Armar el pedido a los proveedores", momento: "dia", dias: [4], rol: "encargado" },
  { texto: "Barrer y pasar el trapo al local", momento: "cerrar", dias: LUN_SAB },
  { texto: "Cerrar la caja y guardar la plata", momento: "cerrar", dias: LUN_SAB, rol: "encargado" },
  { texto: "Sacar la basura y apagar luces y equipos", momento: "cerrar", dias: LUN_SAB },
  { texto: "Pagar el alquiler", momento: "dia", dia_mes: 5, rol: "dueno" },
  { texto: "Pagar luz, gas e internet", momento: "dia", dia_mes: 10, rol: "dueno" },
  { texto: "Pagar el monotributo o los impuestos del mes", momento: "dia", dia_mes: 18, rol: "dueno" },
];

// Chat de WhatsApp con el mensaje escrito. El número se arma como en el sitio
// (lib/whatsapp.ts: 011 15 4444-5555 → 5491144445555). Sin teléfono, o si no
// tiene las cifras de un celular argentino, WhatsApp abre para elegir el contacto
// (mejor que mandarle el mensaje a un número equivocado).
export function enlaceWhatsapp(tel: string | null | undefined, texto: string) {
  const n = numeroWhatsapp(tel);
  return `https://wa.me/${n ?? ""}?text=${encodeURIComponent(texto)}`;
}
