import type { SupabaseClient } from "@supabase/supabase-js";
import { totalReserva } from "@/lib/formato";
import { todas } from "@/lib/supabase/todas";
import type { Database } from "@/lib/supabase/tipos";

// Cuentas que hace la base y devuelven solo el resultado (supabase/33_consultas_rapidas.sql),
// en vez de traer miles de filas para sumarlas acá. Sirven con el cliente del
// usuario o con el de administrador (el resumen de los lunes).

type Cliente = SupabaseClient<Database>;

// Cuántos productos con stock exacto están en el mínimo o debajo.
export async function cuantosReponer(supabase: Cliente, comercio: number) {
  const { data } = await supabase.rpc("cuantos_reponer", { p_comercio: comercio });
  return data ?? 0;
}

// El último costo cargado en Compras de cada producto.
export async function ultimosCostos(supabase: Cliente, comercio: number) {
  const filas = await todas((d, h) => supabase.rpc("ultimos_costos", { p_comercio: comercio }).order("producto_id").range(d, h));
  return new Map(filas.map((c) => [c.producto_id, Number(c.costo_unitario)]));
}

export type VentasDelLapso = {
  cantidad: number;
  total: number; // ya descontado lo devuelto en el lapso
  devuelto: number;
  porMedio: { medio: string; total: number }[]; // de mayor a menor
  productos: { productoId: number | null; nombre: string; unidades: number; vendido: number }[]; // sin orden
};

// Ventas del local (no anuladas) desde / hasta (sin incluir) un momento, menos
// las devoluciones hechas en ese lapso (supabase/35_devoluciones.sql).
export async function resumenVentas(supabase: Cliente, comercio: number, desde: string, hasta?: string): Promise<VentasDelLapso> {
  const { data } = await supabase.rpc("resumen_ventas", { p_comercio: comercio, p_desde: desde, ...(hasta ? { p_hasta: hasta } : {}) });
  const r = (data ?? {}) as { cantidad?: number; total?: number; devuelto?: number; por_medio?: { medio: string; total: number }[]; productos?: { producto_id: number | null; nombre: string; unidades: number; vendido: number }[] };
  return {
    cantidad: Number(r.cantidad ?? 0),
    total: Number(r.total ?? 0),
    devuelto: Number(r.devuelto ?? 0),
    porMedio: (r.por_medio ?? []).map((m) => ({ medio: m.medio, total: Number(m.total) })),
    productos: (r.productos ?? []).map((p) => ({ productoId: p.producto_id, nombre: p.nombre, unidades: Number(p.unidades), vendido: Number(p.vendido) })),
  };
}

// Reservas de VeciRed retiradas desde un momento. No generan una venta del
// mostrador, así que se suman aparte sin contar nada dos veces. La fecha es la
// del último cambio: cuando se marcó retirada (igual que el resumen semanal).
export async function reservasRetiradas(supabase: Cliente, comercio: number, desde: string) {
  const filas = await todas((a, b) =>
    supabase
      .from("reservas")
      .select("producto_id, producto_nombre, cantidad, precio_unitario, descuento, actualizada_en")
      .eq("comercio_id", comercio)
      .eq("estado", "retirada")
      .gte("actualizada_en", desde)
      .order("id")
      .range(a, b),
  );
  return filas.map((r) => ({ productoId: r.producto_id, nombre: r.producto_nombre, unidades: Number(r.cantidad), vendido: totalReserva(r) ?? 0, en: r.actualizada_en }));
}

// Lo más vendido: más unidades primero; si empatan, más plata y después por nombre.
export const masVendidos = <T extends { unidades: number; vendido: number; nombre: string }>(ps: T[], cuantos: number) =>
  [...ps].sort((a, b) => b.unidades - a.unidades || b.vendido - a.vendido || a.nombre.localeCompare(b.nombre, "es")).slice(0, cuantos);

// El pedido con el que llegó cada compra (Qué reponer → historial de pedidos),
// con los nombres de los productos, para comparar lo que llegó con lo pedido.
export async function pedidosDeCompras(supabase: Cliente, comercio: number, compras: number[]) {
  const deCompra = new Map<number, { en: string; items: { id: number; nombre: string; n: number }[] }>();
  if (!compras.length) return deCompra;
  const { data: pedidos } = await supabase.from("pedidos_proveedor").select("compra_id, items, creado_en").eq("comercio_id", comercio).in("compra_id", compras);
  const ids = [...new Set((pedidos ?? []).flatMap((p) => Object.keys(p.items).map(Number)))].filter((n) => n > 0);
  const nombres = await nombresProductos(supabase, comercio, ids);
  for (const p of pedidos ?? [])
    if (p.compra_id)
      deCompra.set(p.compra_id, {
        en: p.creado_en,
        items: Object.entries(p.items).map(([id, n]) => ({ id: Number(id), nombre: "Producto borrado", ...nombres.get(Number(id)), n: Number(n) })),
      });
  return deCompra;
}

// Nombre y unidad de cada producto (de a 200 por consulta).
export async function nombresProductos(supabase: Cliente, comercio: number, ids: number[]) {
  const nombres = new Map<number, { nombre: string; unidad: string }>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from("productos").select("id, nombre, unidad").eq("comercio_id", comercio).in("id", ids.slice(i, i + 200));
    for (const p of data ?? []) nombres.set(p.id, { nombre: p.nombre, unidad: p.unidad });
  }
  return nombres;
}
