type VentaConItems = { venta_items: { producto_id: number | null }[] | null };

/** Cuántos botones se muestran. */
export const MAS_VENDIDOS = 8;

/**
 * Los productos que más se repiten en las ventas: cuenta en cuántas ventas
 * estuvo cada uno, no las cantidades (si no, 500 g de queso o 100 tornillos
 * taparían al pan de todos los días). Con una sola venta no alcanza.
 */
export function masVendidos(ventas: VentaConItems[], existen: Set<number>, cuantos = MAS_VENDIDOS): number[] {
  const veces = new Map<number, number>();
  for (const v of ventas) {
    for (const id of new Set((v.venta_items ?? []).map((i) => i.producto_id))) {
      if (id != null && existen.has(id)) veces.set(id, (veces.get(id) ?? 0) + 1);
    }
  }
  return [...veces]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, cuantos)
    .map(([id]) => id);
}
