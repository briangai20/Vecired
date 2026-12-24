"use server";

import { refresh } from "next/cache";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { mensajeCodigo } from "@/lib/panel/codigos";
import { ajustar } from "@/lib/panel/peso";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { TablesUpdate } from "@/lib/supabase/tipos";

// "Sigue igual" (sin cambio) o "Cambió" (la cantidad, o hay / poco / no hay).
// De las dos maneras el plazo vuelve a empezar.
export async function revisarProducto(id: number, cambio?: number | "hay" | "poco" | "no"): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (!puede(r.acceso, "productos")) return { error: "No tenés permiso para cambiar productos. Pedíselo al dueño del comercio." };
  const supabase = await supabaseServidor();
  const comercio = r.acceso.comercio.id;
  const { data: p } = await supabase.from("productos").select("modo, unidad").eq("id", id).eq("comercio_id", comercio).maybeSingle();
  if (!p) return { error: "No encontramos ese producto. Actualizá la página." };

  const datos: TablesUpdate<"productos"> = { actualizado_en: new Date().toISOString() };
  if (cambio !== undefined) {
    if (p.modo === "exacto" && typeof cambio === "number" && Number.isFinite(cambio) && cambio >= 0 && cambio <= 99_999) datos.stock = ajustar(cambio, p.unidad);
    else if (p.modo === "semaforo" && (cambio === "hay" || cambio === "poco" || cambio === "no")) datos.semaforo = cambio;
    else return { error: "Poné una cantidad válida." };
  }
  const { data: guardado, error } = await supabase.from("productos").update(datos).eq("id", id).eq("comercio_id", comercio).select("id");
  if (error) return { error: mensajeCodigo(error.message) ?? (error.code === "P0001" ? error.message : "No pudimos guardarlo. Probá de nuevo.") };
  if (!guardado?.length) return { error: "No pudimos guardarlo. Probá de nuevo." };
  refresh();
  return {};
}
