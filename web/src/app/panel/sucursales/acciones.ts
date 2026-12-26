"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { accesoPanel, COOKIE_EQUIPO, COOKIE_LOCAL } from "@/lib/panel/acceso";
import { supabaseServidor } from "@/lib/supabase/servidor";

const CINCO_ANIOS = 60 * 60 * 24 * 365 * 5;
const opciones = (maxAge: number) => ({ httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/", maxAge });

// Cambia el local con el que se trabaja en el panel (solo uno de los suyos,
// y nunca en un equipo fijo).
export async function elegirLocal(d: FormData) {
  const id = Number(d.get("local"));
  const r = await accesoPanel();
  // Fuera de horario en un local: puede pasar a otro que esté abierto.
  if ("falta" in r) {
    if (r.falta === "horario" && r.fuera.locales.some((l) => l.id === id)) await guardarLocal(id);
    redirect("/panel");
  }
  if (!r.acceso.fijo && r.acceso.locales.some((l) => l.id === id)) await guardarLocal(id);
  const volver = String(d.get("volver") ?? "");
  redirect(volver.startsWith("/panel") ? volver : "/panel");
}

export async function guardarLocal(id: number) {
  (await cookies()).set(COOKIE_LOCAL, String(id), opciones(60 * 60 * 24 * 365));
}

// El dueño fija este equipo en el local actual: desde acá solo se ve y se
// toca esta sucursal. Hace falta que tenga su código de dueño (para liberarlo).
export async function fijarEquipo(): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  const a = r.acceso;
  if (a.rol !== "dueno") return { error: "Solo el dueño puede fijar el equipo." };
  const supabase = await supabaseServidor();
  const { data } = await supabase.rpc("estado_codigos", { p_comercio: a.comercio.id });
  if (!(data as { dueno?: boolean } | null)?.dueno) return { error: "Primero creá tu código de dueño en Seguridad y registro: lo vas a necesitar para liberar el equipo." };
  (await cookies()).set(COOKIE_EQUIPO, String(a.comercio.id), opciones(CINCO_ANIOS));
  refresh();
  return {};
}

// Liberar el equipo: solo con el código del dueño.
export async function liberarEquipo(codigo: string): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  const limpio = String(codigo ?? "").replace(/\D/g, "");
  if (limpio.length < 4) return { error: "Escribí el código del dueño." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("desbloquear", { p_comercio: r.acceso.comercio.id, p_codigo: limpio });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos revisar el código. Probá de nuevo." };
  if (data?.[0]?.rol !== "dueno") return { error: "Ese no es el código del dueño." };
  await supabase.rpc("bloquear", { p_comercio: r.acceso.comercio.id });
  (await cookies()).delete(COOKIE_EQUIPO);
  refresh();
  return {};
}

export type Copiado = { proveedores: number; vinculados: number; tareas: number; seguridad: boolean; codigo: boolean };

// Trae a este local los proveedores, las tareas y la seguridad de otra
// sucursal del dueño (supabase/53_copiar_estructura.sql). Lo que ya está no se repite.
export async function traerEstructura(origen: number): Promise<{ error?: string; copiado?: Copiado }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (r.acceso.rol !== "dueno") return { error: "Solo el dueño puede traer datos de otra sucursal." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("copiar_estructura", { p_origen: origen, p_destino: r.acceso.comercio.id });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos traer los datos. Probá de nuevo." };
  refresh();
  return { copiado: data as Copiado };
}

// Qué locales se muestran entre sí en su página pública. La base solo cambia
// los del dueño que está conectado.
export async function guardarMostrar(ids: number[]): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (r.acceso.rol !== "dueno" || r.acceso.fijo) return { error: "Solo el dueño puede cambiar esto, desde un equipo sin fijar." };
  const propios = r.acceso.locales.filter((l) => l.propio).map((l) => l.id);
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("mostrar_sucursales", { p_locales: propios.filter((id) => ids.includes(id)) });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos guardar el cambio. Probá de nuevo." };
  refresh();
  return {};
}
