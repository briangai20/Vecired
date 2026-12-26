// Orden y filtro de los productos en la página de un comercio. Los nombres en la
// dirección (?orden=precio&stock=1) son los mismos que en la búsqueda del inicio.
export const ORDENES_CATALOGO = { nombre: "Por nombre", precio: "Menor precio", precio_mayor: "Mayor precio" } as const;
export type OrdenCatalogo = keyof typeof ORDENES_CATALOGO;

export const leerOrden = (v: unknown): OrdenCatalogo => (v === "precio" || v === "precio_mayor" ? v : "nombre");

/** Los que se muestran, en el orden elegido. Lo que no tiene precio va siempre al final. */
export function ordenarCatalogo<T extends { precio: number | null; hay: boolean }>(items: T[], orden: OrdenCatalogo, soloConStock: boolean): T[] {
  const lista = soloConStock ? items.filter((i) => i.hay) : items;
  if (orden === "nombre") return lista;
  const signo = orden === "precio" ? 1 : -1;
  return [...lista].sort((a, b) => (a.precio == null || b.precio == null ? Number(a.precio == null) - Number(b.precio == null) : signo * (a.precio - b.precio)));
}
