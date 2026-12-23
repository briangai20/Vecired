// Conteo de stock: se pasan los códigos (cámara o lector) y se comparan con
// lo que dice el sistema. Acá está la parte que no depende de la pantalla.

import { redondear3 } from "./peso";

export type ProductoConteo = {
  id: number;
  nombre: string;
  codigo: string | null;
  precio?: number | null; // para las etiquetas de balanza que traen el importe
  stock: number | null;
  exacto: boolean;
  unidad?: string; // "kg", "metro", "litro" o por unidad
  ubicacion: string | null;
  texto: string; // nombre, marca, código… para buscar por nombre
};

// "Qué vas a contar": todo, una ubicación, lo que no tiene ubicación o los
// productos que VeciRed propone contar hoy (conteo de a poco).
export const TODO = "";
export const SIN_UBICACION = "__sin__";
export const DE_HOY = "__hoy__";
export const enAlcance = (p: ProductoConteo, alcance: string, deHoy?: Set<number>) =>
  alcance === TODO ? true : alcance === DE_HOY ? !!deHoy?.has(p.id) : alcance === SIN_UBICACION ? !p.ubicacion?.trim() : p.ubicacion?.trim() === alcance;

// Un código leído puede venir con espacios o con un 0 de más adelante
// (el mismo producto en EAN-13 y UPC-12).
const limpiarCodigo = (c: string) => c.replace(/\s/g, "").toUpperCase();
const sinCerosAdelante = (c: string) => (/^\d+$/.test(c) ? c.replace(/^0+/, "") : c);

export function buscarPorCodigo(productos: ProductoConteo[], leido: string): ProductoConteo | null {
  const c = limpiarCodigo(leido);
  if (!c) return null;
  const exacto = productos.find((p) => p.codigo && limpiarCodigo(p.codigo) === c);
  if (exacto) return exacto;
  const corto = sinCerosAdelante(c);
  return productos.find((p) => p.codigo && sinCerosAdelante(limpiarCodigo(p.codigo)) === corto) ?? null;
}

export type Fila = { producto: ProductoConteo; sistema: number | null; contado: number; diferencia: number | null };

// Lo contado frente al sistema. Con "sinContarEnCero", lo de la parte que se
// está contando y no apareció queda en 0 (solo los de cantidad exacta con stock).
export function filasConteo(productos: ProductoConteo[], contados: Record<number, number>, alcance: string, sinContarEnCero: boolean, deHoy?: Set<number>): Fila[] {
  const filas: Fila[] = [];
  for (const p of productos) {
    const c = contados[p.id];
    if (c != null) {
      const sistema = p.exacto ? (p.stock ?? 0) : null;
      filas.push({ producto: p, sistema, contado: c, diferencia: sistema == null ? null : redondear3(c - sistema) });
    } else if (sinContarEnCero && p.exacto && (p.stock ?? 0) > 0 && enAlcance(p, alcance, deHoy)) {
      filas.push({ producto: p, sistema: p.stock ?? 0, contado: 0, diferencia: -(p.stock ?? 0) });
    }
  }
  return filas;
}

export function resumenConteo(filas: Fila[]) {
  let iguales = 0;
  let sobran = 0; // hay más de lo que dice el sistema
  let faltan = 0;
  let sinCantidad = 0; // no tenían cantidad exacta: pasan a tenerla
  for (const f of filas) {
    if (f.diferencia == null) sinCantidad++;
    else if (f.diferencia === 0) iguales++;
    else if (f.diferencia > 0) sobran++;
    else faltan++;
  }
  return { iguales, sobran, faltan, sinCantidad, cambian: sobran + faltan + sinCantidad };
}

// Lo que no se contó todavía en la parte elegida.
export const sinContar = (productos: ProductoConteo[], contados: Record<number, number>, alcance: string, deHoy?: Set<number>) =>
  productos.filter((p) => contados[p.id] == null && enAlcance(p, alcance, deHoy));
