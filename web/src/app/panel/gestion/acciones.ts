"use server";

import { refresh } from "next/cache";
import { accesoPanel, usa } from "@/lib/panel/acceso";
import { formatosDe, type FormatoBalanza } from "@/lib/panel/balanza";
import { pagoOnlineListo } from "@/lib/mercadopago/api";
import { modulosPara } from "@/lib/panel/modulos";
import { PASOS_REDONDEO } from "@/lib/panel/redondeo";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Guarda qué funciones usa el comercio. Solo el dueño (la base lo vuelve a
// controlar: supabase/58_gestion_por_comercio.sql).
export async function guardarGestion(funciones: string[], redondeo: number, balanza: FormatoBalanza[]): Promise<{ error?: string; ok?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  const a = r.acceso;
  if (a.rol !== "dueno") return { error: "Solo el dueño puede cambiar la gestión." };
  const supabase = await supabaseServidor();
  const { data: otros } = await supabase.rpc("otras_sucursales", { p_local: a.comercio.id });
  const elegidas = modulosPara(!!otros?.length, pagoOnlineListo())
    .map((m) => m.id)
    .filter((id) => Array.isArray(funciones) && funciones.includes(id));
  if (usa(a, "turnos") && !elegidas.includes("turnos")) {
    const { data: abierto } = await supabase.from("turnos_caja").select("cajero").eq("comercio_id", a.comercio.id).is("cerrado_en", null).maybeSingle();
    if (abierto) return { error: `Está abierto el turno de ${abierto.cajero}: cerralo antes de apagar los turnos.` };
  }
  const { error } = await supabase.from("gestion_comercio").upsert({ comercio_id: a.comercio.id, funciones: elegidas, redondeo: PASOS_REDONDEO.find((x) => x === redondeo) ?? 10, balanza: formatosDe(balanza), actualizado_en: new Date().toISOString() });
  if (error) {
    console.error("[mi gestión]", error.code, error.message);
    return { error: "No pudimos guardar tu gestión. Probá de nuevo en un rato." };
  }
  refresh();
  return { ok: "Listo: el panel ya muestra solo lo que elegiste." };
}

// "Ahora no" en el aviso de una función nueva: queda como estaba y no se avisa más.
export async function descartarNovedades() {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.rol !== "dueno") return;
  const supabase = await supabaseServidor();
  await supabase.from("gestion_comercio").update({ actualizado_en: new Date().toISOString() }).eq("comercio_id", r.acceso.comercio.id);
  refresh();
}
