"use server";

import { refresh } from "next/cache";
import { accesoPanel } from "@/lib/panel/acceso";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Horario de ingreso del equipo. Los controles los hace la base
// (supabase/69_presupuestos_y_horario_del_equipo.sql).

const motivo = (e: { message: string; code?: string }) => (e.code === "P0001" ? `${e.message}.` : "No pudimos hacerlo. Probá de nuevo.");

// Alguien del equipo, fuera de horario, con el código que le dio el dueño.
export async function entrarConCodigo(comercio: number, codigo: string): Promise<{ error?: string }> {
  const limpio = String(codigo ?? "").replace(/\D/g, "");
  if (limpio.length !== 6) return { error: "El código tiene 6 números." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("entrar_fuera_de_hora", { p_comercio: comercio, p_codigo: limpio });
  if (error) return { error: motivo(error) };
  if (!data) return { error: "El código no es correcto, ya se usó o venció." };
  refresh();
  return {};
}

async function dueno() {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.rol !== "dueno") return null;
  return { comercio: r.acceso.comercio.id, supabase: await supabaseServidor() };
}
const SOLO_DUENO = { error: "Esto lo maneja solo el dueño." };

export async function crearCodigoIngreso(horas: number): Promise<{ error?: string; codigo?: string }> {
  const d = await dueno();
  if (!d) return SOLO_DUENO;
  const { data, error } = await d.supabase.rpc("crear_codigo_ingreso", { p_comercio: d.comercio, p_horas: Math.trunc(Number(horas)) || 0 });
  if (error) return { error: motivo(error) };
  refresh();
  return { codigo: data ?? undefined };
}

export async function cancelarIngreso(id: number): Promise<{ error?: string }> {
  const d = await dueno();
  if (!d) return SOLO_DUENO;
  const { error } = await d.supabase.rpc("cancelar_ingreso", { p_id: id });
  if (error) return { error: motivo(error) };
  refresh();
  return {};
}

export async function fijarHorarioEquipo(activo: boolean): Promise<{ error?: string }> {
  const d = await dueno();
  if (!d) return SOLO_DUENO;
  const { error } = await d.supabase.rpc("fijar_horario_equipo", { p_comercio: d.comercio, p_activo: !!activo });
  if (error) return { error: motivo(error) };
  refresh();
  return {};
}
