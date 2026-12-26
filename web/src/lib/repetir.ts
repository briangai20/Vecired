import type { ItemCarrito } from "@/lib/carrito";

// "Reservar de nuevo": qué va al carrito de un pedido que ya se retiró, con el
// precio y el stock de hoy, y qué cosas no se pueden o quedaron en menos.
export type ItemRepetir = { id: number | null; nombre: string; cantidad: number; foto: string | null };
type Hoy = Record<number, { nombre: string; precio: number | null; sePuede: boolean; maximo: number }>;

export function planRepetir(items: ItemRepetir[], hoy: Hoy) {
  const van = new Map<number, ItemCarrito>();
  const pedidas = new Map<number, number>();
  const faltan: string[] = [];
  for (const i of items) {
    const p = i.id == null ? undefined : hoy[i.id];
    if (i.id == null || !p?.sePuede) {
      if (!faltan.includes(i.nombre)) faltan.push(i.nombre);
      continue;
    }
    const cantidad = (pedidas.get(i.id) ?? 0) + i.cantidad;
    pedidas.set(i.id, cantidad);
    van.set(i.id, { id: i.id, nombre: p.nombre, precio: p.precio, foto: i.foto, cantidad: Math.min(cantidad, p.maximo), maximo: p.maximo });
  }
  const menos = [...van.values()].filter((v) => v.cantidad < pedidas.get(v.id)!);
  return { van: [...van.values()], faltan, menos };
}
