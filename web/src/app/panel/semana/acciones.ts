"use server";

import { refresh } from "next/cache";
import { accesoPanel } from "@/lib/panel/acceso";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Recibir (o no) el resumen de la semana por mail los lunes. Se guarda en el
// perfil del usuario (user_metadata.resumen_semanal), no hace falta otra tabla.
export async function cambiarResumenMail(recibir: boolean) {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.rol !== "dueno") return { error: "Solo el dueño puede cambiar esto." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.auth.updateUser({ data: { resumen_semanal: recibir } });
  if (error) return { error: "No pudimos guardar el cambio. Probá de nuevo." };
  refresh();
  return { ok: true };
}
