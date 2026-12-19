import "server-only";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { paraContarHoy, type Propuesto } from "./conteo-diario";
import { hoyAR } from "./gestion";

export const CONTAR_POR_DIA = 5; // lo que se propone si no eligen otra cantidad
export const inicioHoyAR = () => new Date(`${hoyAR().fecha}T00:00:00-03:00`).getTime();

// Los productos para contar hoy (hasta 20, en orden: el panel muestra los
// primeros 5, 10 o 20 según elija el comercio).
export async function propuestosHoy(comercioId: number): Promise<Propuesto[]> {
  const supabase = await supabaseServidor();
  const ahora = Date.now();
  const hace30 = new Date(ahora - 30 * 86_400_000).toISOString();
  const [{ data: productos }, { data: conteos }, { data: vendidos }, { data: retiradas }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, stock").eq("comercio_id", comercioId).eq("modo", "exacto").order("id").range(d, h)),
    paginado((d, h) => supabase.from("conteos_producto").select("producto_id, contado_en, diferencias").eq("comercio_id", comercioId).order("producto_id").range(d, h)),
    paginado((d, h) =>
      supabase
        .from("venta_items")
        .select("producto_id, cantidad, ventas!inner(comercio_id, creada_en, anulada_en)")
        .eq("ventas.comercio_id", comercioId)
        .gte("ventas.creada_en", hace30)
        .is("ventas.anulada_en", null)
        .not("producto_id", "is", null)
        .order("id")
        .range(d, h),
    ),
    paginado((d, h) =>
      supabase.from("reservas").select("producto_id, cantidad").eq("comercio_id", comercioId).eq("estado", "retirada").gte("creada_en", hace30).not("producto_id", "is", null).order("id").range(d, h),
    ),
  ]);
  const vendido = new Map<number, number>();
  for (const v of [...(vendidos ?? []), ...(retiradas ?? [])]) if (v.producto_id) vendido.set(v.producto_id, (vendido.get(v.producto_id) ?? 0) + Number(v.cantidad));
  const conteo = new Map((conteos ?? []).map((c) => [c.producto_id, c]));
  return paraContarHoy(
    (productos ?? []).map((p) => ({
      id: p.id,
      stock: p.stock ?? 0,
      vendido30: vendido.get(p.id) ?? 0,
      contadoEn: conteo.get(p.id)?.contado_en ?? null,
      diferencias: conteo.get(p.id)?.diferencias ?? 0,
    })),
    20,
    ahora,
    inicioHoyAR(),
  );
}
