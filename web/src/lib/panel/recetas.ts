// Recetas e insumos (supabase/63_recetas_e_insumos.sql): qué ingredientes lleva
// un producto, cuánto cuesta hacerlo y para cuántos alcanza lo que hay. Las
// mismas cuentas que hace la base al vender o elaborar. Probado en recetas.test.ts.

import { redondear3, textoCantidad, vaSuelto } from "./peso";

// venta: se arma al vender (sándwich); tanda: se elabora antes (pan).
export type FormaReceta = "venta" | "tanda";
export type ItemReceta = { insumo: number; cantidad: number };
export type Receta = { producto: number; forma: FormaReceta; rinde: number; items: ItemReceta[] };
export type Insumo = { id: number; nombre: string; unidad?: string; stock: number | null; exacto: boolean; costo: number | null };

// Cuánto se usa de un ingrediente para hacer "cuanto". Lo que va por unidad se
// redondea para arriba: no se usa medio huevo.
export function seUsa(cantidad: number, rinde: number, cuanto: number, unidad?: string) {
  const n = redondear3((cantidad * cuanto) / rinde);
  return vaSuelto(unidad) ? n : Math.ceil(n);
}

export type Uso = { insumo: Insumo; usa: number; falta: number };

export function usos(receta: Receta, cuanto: number, insumos: Map<number, Insumo>): Uso[] {
  return receta.items.flatMap((i) => {
    const insumo = insumos.get(i.insumo);
    if (!insumo) return [];
    const usa = seUsa(i.cantidad, receta.rinde, cuanto, insumo.unidad);
    return [{ insumo, usa, falta: insumo.exacto ? Math.max(0, redondear3(usa - (insumo.stock ?? 0))) : 0 }];
  });
}

// Lo que cuesta hacer uno (o un kilo). Sin el costo de algún ingrediente no se
// inventa: costo null y los nombres de los que faltan.
export function costoReceta(items: ItemReceta[], rinde: number, insumos: Map<number, Insumo>): { costo: number | null; sinCosto: string[] } {
  let suma = 0;
  const sinCosto: string[] = [];
  for (const i of items) {
    const x = insumos.get(i.insumo);
    if (x?.costo == null) sinCosto.push(x?.nombre ?? "un ingrediente borrado");
    else suma += x.costo * i.cantidad;
  }
  return { costo: sinCosto.length || !items.length || !(rinde > 0) ? null : Math.round((suma / rinde) * 100) / 100, sinCosto };
}

// Para cuántos alcanza lo que hay y qué ingrediente se termina primero.
// null: ningún ingrediente tiene cantidad exacta.
export function alcanzaPara(receta: Pick<Receta, "rinde" | "items">, insumos: Map<number, Pick<Insumo, "nombre" | "stock" | "exacto">>, unidad?: string): { cuanto: number; limita: string } | null {
  let menor: { cuanto: number; limita: string } | null = null;
  for (const i of receta.items) {
    const x = insumos.get(i.insumo);
    if (!x?.exacto) continue;
    // El resto chico evita que 0,24 / 0,08 dé 2,9999.
    const n = (Math.max(0, x.stock ?? 0) * receta.rinde) / i.cantidad + 1e-6;
    const cuanto = vaSuelto(unidad) ? Math.floor(n * 1000) / 1000 : Math.floor(n);
    if (!menor || cuanto < menor.cuanto) menor = { cuanto, limita: x.nombre };
  }
  return menor;
}

// Qué parte del precio es ganancia (en %).
export const margenDe = (precio: number | null, costo: number | null) => (precio && costo != null ? Math.round(((precio - costo) / precio) * 100) : null);

// "Harina (faltan 2 kg), Huevo (faltan 1)"
export const textoFaltantes = (us: Uso[]) =>
  us
    .filter((u) => u.falta > 0)
    .map((u) => `${u.insumo.nombre} (${vaSuelto(u.insumo.unidad) || u.falta !== 1 ? "faltan" : "falta"} ${textoCantidad(u.falta, u.insumo.unidad)})`)
    .join(", ");
