import type { SupabaseClient } from "@supabase/supabase-js";
import { DIAS_STOCK, sinStock } from "@/lib/formato";
import type { Database } from "@/lib/supabase/tipos";

// Revisar el stock antes de que la página lo muestre "sin confirmar": se avisa
// 2 días antes (1 en los de "hay / poco / no hay"). El aviso de la campanita usa
// los mismos plazos (supabase/72_agotado_no_vence.sql). Probado en revisar-stock.test.ts.
const DIA = 86_400_000;
export const AVISO_ANTES = { exacto: 2, semaforo: 1 } as const;

type ConPlazo = { modo: string; actualizado_en: string; stock: number | null; semaforo: string | null };
const conPlazo = (modo: string): modo is keyof typeof DIAS_STOCK => modo === "exacto" || modo === "semaforo";

// Días que faltan para que figure sin confirmar (0: ya figura). null: no hay que revisarlo todavía.
export function diasParaVencer(p: ConPlazo, ahora: Date): number | null {
  if (!conPlazo(p.modo) || sinStock(p)) return null; // lo agotado no vence
  const faltan = DIAS_STOCK[p.modo] - (ahora.getTime() - new Date(p.actualizado_en).getTime()) / DIA;
  return faltan < 0 ? 0 : faltan <= AVISO_ANTES[p.modo] ? Math.max(1, Math.ceil(faltan)) : null;
}

// Primero lo que más fácil termina en una reserva fallida: lo más visto y, a
// igual cantidad de visitas, lo que tiene menos unidades.
export function ordenarRevision<T extends { visitas: number; stock: number | null; nombre: string }>(ps: T[]) {
  return [...ps].sort((a, b) => b.visitas - a.visitas || (a.stock ?? Infinity) - (b.stock ?? Infinity) || a.nombre.localeCompare(b.nombre, "es"));
}

// Cuántos productos publicados hay para revisar (los que están por vencer y los que ya vencieron).
export async function cuantosRevisar(supabase: SupabaseClient<Database>, comercio: number) {
  const contar = async (modo: keyof typeof DIAS_STOCK) => {
    const antesDe = new Date(new Date().getTime() - (DIAS_STOCK[modo] - AVISO_ANTES[modo]) * DIA).toISOString();
    const base = supabase.from("productos").select("id", { count: "exact", head: true }).eq("comercio_id", comercio).eq("activo", true).eq("modo", modo).lte("actualizado_en", antesDe);
    const { count } = await (modo === "exacto" ? base.gt("stock", 0) : base.or("semaforo.is.null,semaforo.neq.no"));
    return count ?? 0;
  };
  const [exactos, semaforos] = await Promise.all([contar("exacto"), contar("semaforo")]);
  return exactos + semaforos;
}
