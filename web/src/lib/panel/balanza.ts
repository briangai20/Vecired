// Etiquetas de la balanza (función "balanza" de Mi gestión,
// supabase/62_etiquetas_de_balanza.sql). Son un EAN-13 que empieza con 2:
//   prefijo (2 números) + producto (4 a 6) + peso o importe (el resto) + verificador
// Cada balanza lo arma a su manera (de fábrica o como la dejó el técnico): el
// dueño lee una etiqueta suya y elige la lectura que coincide con lo impreso.
// El número de producto es el "código" del producto en VeciRed.
// Probado en balanza.test.ts.

import { plataExacta } from "@/lib/formato";
import { verificadorEan } from "./codigo-barras";
import { importe, redondear3, textoCantidad, vaSuelto } from "./peso";

// peso: en gramos; pesos: el importe sin centavos; centavos: el importe con centavos.
export type ValorEtiqueta = "peso" | "pesos" | "centavos";
export type FormatoBalanza = { prefijo: string; producto: number; valor: ValorEtiqueta };
export type LecturaEtiqueta = { codigo: string; producto: string; valor: ValorEtiqueta; cuanto: number }; // cuanto: kilos o pesos

const LARGOS = [4, 5, 6];
const VALORES: ValorEtiqueta[] = ["peso", "pesos", "centavos"];
export const MAX_FORMATOS = 5;

const limpio = (c: string) => c.replace(/\s/g, "");
const sinCeros = (c: string) => c.replace(/^0+/, "");

export function esDeBalanza(codigo: string) {
  const c = limpio(codigo);
  return /^2\d{12}$/.test(c) && verificadorEan(c.slice(0, 12)) === c[12];
}

// Los formatos guardados, descartando lo que no tenga sentido (uno por prefijo).
export function formatosDe(x: unknown): FormatoBalanza[] {
  const lista: FormatoBalanza[] = [];
  for (const f of Array.isArray(x) ? x : []) {
    if (!f || typeof f !== "object") continue;
    const { prefijo, producto, valor } = f as Record<string, unknown>;
    if (typeof prefijo !== "string" || !/^2\d$/.test(prefijo) || !LARGOS.includes(producto as number) || !VALORES.includes(valor as ValorEtiqueta)) continue;
    if (!lista.some((y) => y.prefijo === prefijo)) lista.push({ prefijo, producto: producto as number, valor: valor as ValorEtiqueta });
  }
  return lista.slice(0, MAX_FORMATOS);
}

function leerCon(c: string, f: FormatoBalanza): LecturaEtiqueta {
  const n = Number(c.slice(2 + f.producto, 12));
  return { codigo: c, producto: sinCeros(c.slice(2, 2 + f.producto)), valor: f.valor, cuanto: f.valor === "peso" ? n / 1000 : f.valor === "centavos" ? n / 100 : n };
}

// Lo que dice una etiqueta, o null si no es de la balanza del comercio.
export function leerEtiqueta(codigo: string, formatos: FormatoBalanza[]): LecturaEtiqueta | null {
  const c = limpio(codigo);
  const f = esDeBalanza(c) ? formatos.find((x) => c.startsWith(x.prefijo)) : undefined;
  return f ? leerCon(c, f) : null;
}

// Todas las maneras de leer una etiqueta, para que el dueño elija la que
// coincide con lo impreso. Sin las que no pueden ser (más de 50 kg, en cero).
export function lecturasPosibles(codigo: string): { formato: FormatoBalanza; lectura: LecturaEtiqueta }[] {
  const c = limpio(codigo);
  if (!esDeBalanza(c)) return [];
  return [5, 4, 6]
    .flatMap((producto) => VALORES.map((valor) => ({ prefijo: c.slice(0, 2), producto, valor })))
    .map((formato) => ({ formato, lectura: leerCon(c, formato) }))
    .filter(({ lectura: l }) => l.producto && l.cuanto > 0 && (l.valor !== "peso" || l.cuanto <= 50));
}

export const textoValor = (l: LecturaEtiqueta) => (l.valor === "peso" ? textoCantidad(l.cuanto, "kg") : plataExacta(l.cuanto));

// El producto con ese número (con o sin ceros adelante). Si hay dos, el que se pesa.
export function productoDeEtiqueta<T extends { codigo: string | null; unidad?: string }>(productos: T[], l: LecturaEtiqueta): T | null {
  const son = productos.filter((p) => p.codigo && /^\d{1,6}$/.test(limpio(p.codigo)) && sinCeros(limpio(p.codigo)) === l.producto);
  return son.find((p) => vaSuelto(p.unidad)) ?? son[0] ?? null;
}

// Cuánto lleva según la etiqueta. Si trae el importe, el peso sale del precio
// del producto: el que da ese importe o, si no hay uno justo, el de abajo (el
// cliente nunca paga más de lo que dice la etiqueta, salvo el redondeo de la balanza).
export function cantidadDeEtiqueta(l: LecturaEtiqueta, p: { nombre: string; precio?: number | null; unidad?: string }): { cantidad: number } | { error: string } {
  if (!(l.cuanto > 0)) return { error: `La etiqueta de “${p.nombre}” viene en cero: pesalo de nuevo.` };
  if (l.valor === "peso") {
    if (!vaSuelto(p.unidad)) return { error: `“${p.nombre}” está cargado por unidad y la etiqueta trae el peso: cambialo a “Por kilo” en Productos y stock.` };
    return { cantidad: redondear3(l.cuanto) };
  }
  if (!p.precio) return { error: `“${p.nombre}” no tiene precio: cargáselo para poder leer la etiqueta.` };
  const margen = l.valor === "pesos" ? 0.5 : 0.005;
  if (!vaSuelto(p.unidad)) {
    const n = Math.round(l.cuanto / p.precio);
    if (n < 1 || Math.abs(n * p.precio - l.cuanto) > margen) return { error: `La etiqueta de “${p.nombre}” dice ${textoValor(l)}, que no coincide con su precio de ${plataExacta(p.precio)}. Revisá el precio en la balanza o en VeciRed.` };
    return { cantidad: n };
  }
  let cantidad = redondear3(l.cuanto / p.precio);
  if (importe(p.precio, cantidad) > l.cuanto + margen) cantidad = redondear3(cantidad - 0.001);
  return cantidad > 0 ? { cantidad } : { error: `La etiqueta de “${p.nombre}” dice ${textoValor(l)}: es menos de un gramo. Revisá el precio.` };
}
