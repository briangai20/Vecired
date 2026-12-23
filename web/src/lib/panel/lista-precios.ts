// Lista de precios para mandar por WhatsApp (pantalla en
// app/panel/productos/lista). Usa el formato de WhatsApp: *negrita* y
// ~tachado~. Está acá para probarla (lista-precios.test.ts).

import { porUnidad } from "./peso";

export type ItemLista = {
  nombre: string;
  medida?: string;
  grupo?: string;
  precio: number;
  unidad?: string; // "/kg" al lado del precio
  oferta?: number | null; // precio de oferta vigente
  promo?: string | null; // "4x3", "20% de descuento"…
};

export type OpcionesLista = {
  comercio: string;
  fecha: string; // AAAA-MM-DD
  saludo?: string; // primer renglón (si está vacío, va el título)
  agrupar?: boolean; // por rubro
  enlace?: string | null; // la página del comercio en VeciRed
};

// Precio sin centavos si es redondo: "$ 1.150", "$ 99,50".
export const precioLista = (n: number) => "$ " + n.toLocaleString("es-AR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });

// Que el nombre no rompa el formato de WhatsApp (asteriscos, guiones bajos, virgulillas).
const limpio = (s: string) => s.replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim();

function renglon(i: ItemLista) {
  const medida = i.medida && !i.nombre.toLowerCase().includes(i.medida.toLowerCase()) ? ` ${limpio(i.medida)}` : "";
  const precio = i.oferta != null && i.oferta < i.precio ? `~${precioLista(i.precio)}~ *${precioLista(i.oferta)}${porUnidad(i.unidad)}* 🔥` : precioLista(i.precio) + porUnidad(i.unidad);
  return `• ${limpio(i.nombre)}${medida}: ${precio}${i.promo ? ` (${limpio(i.promo)})` : ""}`;
}

export function armarLista(items: ItemLista[], o: OpcionesLista) {
  const [a, m, d] = o.fecha.split("-");
  const l: string[] = [];
  const saludo = o.saludo?.trim();
  if (saludo) l.push(saludo, "");
  l.push(`*${limpio(o.comercio)}* · Lista de precios`, `Actualizada el ${Number(d)}/${Number(m)}/${a}`);
  const orden = (x: ItemLista, y: ItemLista) => x.nombre.localeCompare(y.nombre, "es");
  if (o.agrupar) {
    const grupos = new Map<string, ItemLista[]>();
    for (const i of items) {
      const g = limpio(i.grupo ?? "") || "Otros";
      grupos.set(g, [...(grupos.get(g) ?? []), i]);
    }
    // Por nombre de rubro, con "Otros" al final.
    const nombres = [...grupos.keys()].sort((x, y) => Number(x === "Otros") - Number(y === "Otros") || x.localeCompare(y, "es"));
    for (const g of nombres) l.push("", `*${g.toUpperCase()}*`, ...grupos.get(g)!.sort(orden).map(renglon));
  } else {
    l.push("", ...[...items].sort(orden).map(renglon));
  }
  l.push("", "Precios sujetos a cambio.");
  if (o.enlace) l.push(`Reservá y retirá en el local: ${o.enlace}`);
  return l.join("\n");
}
