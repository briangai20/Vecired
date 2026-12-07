// "Ya lo pedí": el pedido mandado a un proveedor queda anotado en el equipo
// (localStorage) hasta que se carga una compra de ese proveedor, para no
// pedir dos veces lo mismo. Está acá para probarlo (pedidos.test.ts).

export type PedidoAnotado = { en: string; items: Record<number, number> };

// Pasado este tiempo sin cargar la compra, la marca se va sola.
export const DIAS_PEDIDO = 21;

export const clavePedido = (comercio: number, proveedor: number | null) => `vecired-pedido-${comercio}-${proveedor ?? "sin"}`;

export function leerPedido(texto: string | null): PedidoAnotado | null {
  if (!texto) return null;
  try {
    const p = JSON.parse(texto) as PedidoAnotado;
    return typeof p?.en === "string" && p.items && typeof p.items === "object" ? p : null;
  } catch {
    return null;
  }
}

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
