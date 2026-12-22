// "Ya lo pedí": el pedido mandado a un proveedor queda anotado en la base
// (tabla pedidos_proveedor, supabase/40_pedidos_proveedor.sql) hasta que se
// carga una compra de ese proveedor, para no pedir dos veces lo mismo. Lo ve
// todo el equipo. Está acá para probarlo (pedidos.test.ts).

export type PedidoAnotado = { en: string; items: Record<string, number> };

// Pasado este tiempo sin cargar la compra, la marca se va sola.
export const DIAS_PEDIDO = 21;

// Sigue valiendo si no se cargó una compra de ese proveedor después de pedir
// y no pasaron DIAS_PEDIDO días.
export function pedidoVigente(p: PedidoAnotado | null, ultimaCompra: string | null, ahora = new Date()) {
  if (!p) return null;
  const en = new Date(p.en).getTime();
  if (Number.isNaN(en) || ahora.getTime() - en > DIAS_PEDIDO * 86_400_000) return null;
  if (ultimaCompra && new Date(ultimaCompra).getTime() >= en) return null;
  return p;
}

// "hoy a las 15:30", "ayer a las 9:05" o "el 3/12 a las 18:00" (hora argentina).
export function cuandoPedido(en: string, ahora = new Date()) {
  const zona = { timeZone: "America/Argentina/Buenos_Aires" } as const;
  const dia = (d: Date) => d.toLocaleDateString("en-CA", zona);
  const d = new Date(en);
  const hora = d.toLocaleTimeString("es-AR", { ...zona, hour: "numeric", minute: "2-digit", hourCycle: "h23" });
  if (dia(d) === dia(ahora)) return `hoy a las ${hora}`;
  if (dia(d) === dia(new Date(ahora.getTime() - 86_400_000))) return `ayer a las ${hora}`;
  return `el ${d.toLocaleDateString("es-AR", { ...zona, day: "numeric", month: "numeric" })} a las ${hora}`;
}

// Un producto del pedido, con el nombre ya puesto.
export type ItemPedido = { id: number; nombre: string; n: number };
export type Diferencia = { id: number; nombre: string; pedido: number; llego: number };

// Lo que llegó en la compra comparado con lo pedido: lo que no vino, lo que
// vino de menos, de más y lo que no estaba en el pedido.
export function compararPedido(pedido: ItemPedido[], llegaron: { producto_id?: number | null; nombre: string; cantidad: number }[]) {
  const llego = new Map<number, { nombre: string; n: number }>();
  for (const i of llegaron) {
    if (!i.producto_id) continue;
    const ya = llego.get(i.producto_id);
    llego.set(i.producto_id, { nombre: i.nombre, n: (ya?.n ?? 0) + i.cantidad });
  }
  const pedidos = new Set(pedido.map((p) => p.id));
  const faltan: Diferencia[] = [];
  const menos: Diferencia[] = [];
  const mas: Diferencia[] = [];
  for (const p of pedido) {
    const l = llego.get(p.id)?.n ?? 0;
    const d = { id: p.id, nombre: p.nombre, pedido: p.n, llego: l };
    if (l <= 0) faltan.push(d);
    else if (l < p.n) menos.push(d);
    else if (l > p.n) mas.push(d);
  }
  const fuera = [...llego].filter(([id]) => !pedidos.has(id)).map(([id, l]) => ({ id, nombre: l.nombre, pedido: 0, llego: l.n }));
  return { faltan, menos, mas, fuera, completo: !faltan.length && !menos.length };
}

// Cuánto se estima gastar con el último precio de compra de cada producto.
export function costoPedido(items: { n: number; costo?: number | null }[]) {
  let total = 0;
  let sinPrecio = 0;
  for (const i of items) {
    if (i.costo != null && i.costo > 0) total += i.n * i.costo;
    else sinPrecio++;
  }
  return { total: Math.round(total * 100) / 100, sinPrecio };
}

// El texto de una diferencia: "Hilo: pediste 6, llegaron 4".
export function textoDiferencia(d: Diferencia) {
  if (!d.pedido) return `${d.nombre}: llegaron ${d.llego} sin estar en el pedido`;
  if (!d.llego) return `${d.nombre}: pediste ${d.pedido}, no llegó`;
  return `${d.nombre}: pediste ${d.pedido}, ${d.llego === 1 ? "llegó 1" : `llegaron ${d.llego}`}`;
}
