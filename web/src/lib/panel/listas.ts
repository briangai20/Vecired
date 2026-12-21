// Listas de precios (supabase/54_listas_de_precios.sql): el precio de un
// producto en una lista es su precio fijo en esa lista o, si no tiene, el
// precio normal con el ajuste de la lista (ej. −15 %), redondeado.
// La misma cuenta la hace la base (precio_en_lista) al registrar la venta.

export type ListaPrecios = { id: number; nombre: string; ajuste: number; redondeo: number; fijos?: Record<number, number> };

export const REDONDEOS = [
  { valor: 0, texto: "Sin redondear" },
  { valor: 1, texto: "A $1" },
  { valor: 10, texto: "A $10" },
  { valor: 50, texto: "A $50" },
  { valor: 100, texto: "A $100" },
] as const;

export function precioEnLista(base: number | null, lista: Pick<ListaPrecios, "ajuste" | "redondeo"> | null, fijo?: number | null): number | null {
  if (fijo != null) return fijo;
  if (base == null) return null;
  if (!lista) return base;
  // En centavos, para que dé lo mismo que en la base.
  const centavos = Math.round(base * (100 + lista.ajuste));
  if (lista.redondeo > 0) {
    const paso = lista.redondeo * 100;
    return Math.max(0, (Math.round(centavos / paso) * paso) / 100);
  }
  return Math.max(0, centavos / 100);
}

export function textoAjuste(ajuste: number): string {
  if (!ajuste) return "Precio normal";
  const n = String(Math.abs(ajuste)).replace(".", ",");
  return ajuste < 0 ? `${n} % menos` : `${n} % más`;
}

// "1.234,50" o "1234.5" o "1.234": con coma, los puntos son de miles; sin
// coma, un punto seguido de 3 cifras al final también es de miles.
export function leerPrecio(texto: string): number | null {
  const t = texto.trim();
  if (!t) return null;
  const limpio = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  return Number(limpio);
}
