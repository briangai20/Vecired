// Promos del mostrador (supabase/56_promos.sql). La base hace la misma cuenta
// en public.aplicar_promos al registrar la venta: si se cambia algo acá, hay
// que cambiarlo allá. Todo va en centavos y redondeando para abajo, para que
// la pantalla y la base den exactamente lo mismo.
//
// Lo que va por peso (0,235 kg) redondea a centavos el importe de cada
// renglón antes de aplicar las promos.
//
// Orden:
//   1. Promos por cantidad de un producto (2x1, 2da al 50 %, % de descuento):
//      en cada renglón, la que más conviene.
//   2. Combos, con los renglones que no tuvieron promo por cantidad: se arma
//      la mayor cantidad posible de cada combo (primero el que más ahorra).
//   3. Descuento general (por medio de pago, día o monto mínimo): el de mayor
//      porcentaje que se cumpla, sobre lo que queda después de 1 y 2.

import { importeCentavos } from "./peso";

export type TipoPromo = "cantidad" | "combo" | "descuento";
export type ModoCantidad = "nxm" | "segunda" | "porcentaje";
export type Promo = {
  id: number;
  nombre: string;
  tipo: TipoPromo;
  producto: number | null; // cantidad
  modo: ModoCantidad | null; // cantidad
  lleva: number | null; // cantidad nxm
  paga: number | null; // cantidad nxm
  porcentaje: number | null; // cantidad (segunda, porcentaje) y descuento
  precio: number | null; // combo: cuánto sale el combo entero
  items: { producto: number; cantidad: number }[]; // combo
  medios: string[]; // descuento: vacío = cualquier medio de pago
  dias: number[]; // 0 = domingo … 6 = sábado; vacío = todos los días
  minimo: number; // descuento: desde cuánto (en pesos)
  hasta: string | null; // "2026-12-31" o sin fecha de fin
};
export type LineaPromo = { producto: number | null; cantidad: number; precio: number };
export type ResultadoPromos = {
  lineas: { descuento: number; etiquetas: string[] }[];
  aplicadas: { nombre: string; descuento: number }[];
  descuento: number;
};

export const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

const centavos = (pesos: number) => Math.round(pesos * 100);

// "2x1", "50 % en la 2da", "20 % menos".
export function textoCantidad(p: Pick<Promo, "modo" | "lleva" | "paga" | "porcentaje">) {
  if (p.modo === "nxm") return `${p.lleva}x${p.paga}`;
  if (p.modo === "segunda") return p.porcentaje === 100 ? "2da gratis" : `${p.porcentaje} % en la 2da`;
  return `${p.porcentaje} % menos`;
}

// Día y fecha de hoy en Argentina, como los usa la base.
export function hoyEnArgentina(ahora = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit", weekday: "short" });
  const partes = Object.fromEntries(f.formatToParts(ahora).map((p) => [p.type, p.value]));
  return { hoy: `${partes.year}-${partes.month}-${partes.day}`, dia: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(partes.weekday) };
}

// Vale hoy (día de la semana y fecha de fin). `hoy` es "AAAA-MM-DD".
export function valeHoy(p: Pick<Promo, "dias" | "hasta">, dia: number, hoy: string) {
  return (!p.dias.length || p.dias.includes(dia)) && (!p.hasta || p.hasta >= hoy);
}

function descuentoCantidad(p: Promo, precio: number, cantidad: number): number {
  if (p.modo === "nxm" && p.lleva && p.paga != null && p.lleva > p.paga) return Math.floor(cantidad / p.lleva) * (p.lleva - p.paga) * precio;
  if (p.modo === "segunda" && p.porcentaje) return Math.floor((Math.floor(cantidad / 2) * precio * p.porcentaje) / 100);
  if (p.modo === "porcentaje" && p.porcentaje) return Math.floor((Math.round(cantidad * 1000) * precio * p.porcentaje) / 100_000);
  return 0;
}

// Reparte un monto en partes proporcionales (para abajo; el último renglón con peso se lleva el resto).
function repartir(total: number, pesos: number[]): number[] {
  const suma = pesos.reduce((t, p) => t + p, 0);
  if (!suma || !total) return pesos.map(() => 0);
  let ultimo = -1;
  pesos.forEach((p, i) => {
    if (p > 0) ultimo = i;
  });
  let usado = 0;
  return pesos.map((p, i) => {
    if (p <= 0) return 0;
    if (i === ultimo) return total - usado;
    const parte = Math.floor((total * p) / suma);
    usado += parte;
    return parte;
  });
}

// medio: con dos medios de pago, "efectivo+transferencia" (el descuento vale si los dos lo tienen).
export function aplicarPromos(lineas: LineaPromo[], promos: Promo[], o: { medio: string; dia: number; hoy: string }): ResultadoPromos {
  const precios = lineas.map((l) => centavos(l.precio));
  const desc = lineas.map(() => 0);
  const etiquetas: string[][] = lineas.map(() => []);
  const aplicadas: { nombre: string; descuento: number }[] = [];
  const anotar = (nombre: string, monto: number) => {
    const ya = aplicadas.find((a) => a.nombre === nombre);
    if (ya) ya.descuento += monto;
    else aplicadas.push({ nombre, descuento: monto });
  };
  const vigentes = promos.filter((p) => valeHoy(p, o.dia, o.hoy)).sort((a, b) => a.id - b.id);

  // 1. Por cantidad.
  lineas.forEach((l, i) => {
    if (!l.producto || l.cantidad <= 0 || precios[i] <= 0) return;
    let mejor = 0;
    let cual: Promo | null = null;
    for (const p of vigentes) {
      if (p.tipo !== "cantidad" || p.producto !== l.producto) continue;
      const d = descuentoCantidad(p, precios[i], l.cantidad);
      if (d > mejor) {
        mejor = d;
        cual = p;
      }
    }
    if (cual) {
      desc[i] = mejor;
      etiquetas[i].push(cual.nombre);
      anotar(cual.nombre, mejor);
    }
  });

  // 2. Combos, con los renglones que no tuvieron promo por cantidad.
  const libres = lineas.map((l, i) => (l.producto && !desc[i] && precios[i] > 0 && l.cantidad > 0 ? l.cantidad : 0));
  const renglonDe = (producto: number) => lineas.findIndex((l, i) => l.producto === producto && libres[i] > 0);
  const combos = vigentes
    .filter((p) => p.tipo === "combo" && p.items.length > 0 && p.precio != null)
    .map((p) => {
      const idx = p.items.map((it) => renglonDe(it.producto));
      const valor = idx.every((x) => x >= 0) ? p.items.reduce((t, it, k) => t + it.cantidad * precios[idx[k]], 0) : 0;
      return { p, idx, ahorro: valor - centavos(p.precio ?? 0) };
    })
    .filter((c) => c.idx.every((x) => x >= 0) && c.ahorro > 0)
    .sort((a, b) => b.ahorro - a.ahorro || a.p.id - b.p.id);
  for (const c of combos) {
    const veces = Math.min(...c.p.items.map((it, k) => Math.floor(libres[c.idx[k]] / it.cantidad)));
    if (veces < 1) continue;
    const partes = repartir(c.ahorro, c.p.items.map((it, k) => it.cantidad * precios[c.idx[k]]));
    c.p.items.forEach((it, k) => {
      const i = c.idx[k];
      libres[i] -= it.cantidad * veces;
      desc[i] += partes[k] * veces;
      if (!etiquetas[i].includes(c.p.nombre)) etiquetas[i].push(c.p.nombre);
    });
    anotar(c.p.nombre, c.ahorro * veces);
  }

  // 3. Descuento general.
  const netos = lineas.map((l, i) => Math.max(0, importeCentavos(precios[i], l.cantidad) - desc[i]));
  const subtotal = netos.reduce((t, n) => t + n, 0);
  const general = vigentes
    .filter((p) => p.tipo === "descuento" && p.porcentaje && (!p.medios.length || o.medio.split("+").every((m) => p.medios.includes(m))) && subtotal >= centavos(p.minimo))
    .sort((a, b) => (b.porcentaje ?? 0) - (a.porcentaje ?? 0) || a.id - b.id)[0];
  if (general && subtotal > 0) {
    const total = Math.floor((subtotal * (general.porcentaje ?? 0)) / 100);
    if (total > 0) {
      repartir(total, netos).forEach((d, i) => {
        if (!d) return;
        desc[i] += d;
        etiquetas[i].push(general.nombre);
      });
      anotar(general.nombre, total);
    }
  }

  return {
    lineas: desc.map((d, i) => ({ descuento: d / 100, etiquetas: etiquetas[i] })),
    aplicadas: aplicadas.map((a) => ({ nombre: a.nombre, descuento: a.descuento / 100 })),
    descuento: desc.reduce((t, d) => t + d, 0) / 100,
  };
}

// Cómo explicar una promo en una línea: "2x1 en Agujas de coser", "1 × Hilo + 1 × Agujas a $ 1.500", "10 % menos pagando con Efectivo · Mar".
export function resumenPromo(p: Promo, nombreProducto: (id: number) => string, medios: Record<string, string>) {
  const cuando = p.dias.length && p.dias.length < 7 ? ` · ${p.dias.map((d) => DIAS_CORTOS[d]).join(", ")}` : "";
  const plata = (n: number) => "$ " + n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
  if (p.tipo === "cantidad") return `${textoCantidad(p)} en ${p.producto ? nombreProducto(p.producto) : "—"}${cuando}`;
  if (p.tipo === "combo") return `${p.items.map((it) => `${it.cantidad} × ${nombreProducto(it.producto)}`).join(" + ")} a ${plata(p.precio ?? 0)}${cuando}`;
  const con = p.medios.length ? ` pagando con ${p.medios.map((m) => medios[m] ?? m).join(" o ")}` : "";
  const desde = p.minimo > 0 ? ` en compras desde ${plata(p.minimo)}` : "";
  return `${p.porcentaje} % menos${con}${desde}${cuando}`;
}
