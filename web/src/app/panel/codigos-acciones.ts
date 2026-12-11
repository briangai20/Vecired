"use server";

import { refresh } from "next/cache";
import { accesoPanel } from "@/lib/panel/acceso";
import { ACCIONES_CODIGO, codigoValido, type AccionCodigo } from "@/lib/panel/codigos";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Códigos de autorización (supabase/44_codigos_registro_y_caja.sql). La base
// controla todo; acá solo se pasa lo que pide la pantalla.

export type EstadoCodigos = { dueno: boolean; encargado: boolean; exigir: AccionCodigo[]; rol: "dueno" | "encargado" | null; hasta: string | null };

async function comercio() {
  const r = await accesoPanel();
  if ("falta" in r) throw new Error("Tu sesión venció. Volvé a ingresar.");
  return { a: r.acceso, supabase: await supabaseServidor() };
}

export async function estadoCodigos(): Promise<EstadoCodigos | null> {
  const { a, supabase } = await comercio();
  const { data } = await supabase.rpc("estado_codigos", { p_comercio: a.comercio.id });
  return (data as EstadoCodigos | null) ?? null;
}

// Pone el código: si es correcto, desbloquea esta cuenta por 3 minutos.
export async function desbloquear(codigo: string): Promise<{ error?: string; rol?: string; hasta?: string }> {
  const { a, supabase } = await comercio();
  const limpio = String(codigo ?? "").replace(/\D/g, "");
  if (!codigoValido(limpio)) return { error: "El código tiene de 4 a 8 números." };
  const { data, error } = await supabase.rpc("desbloquear", { p_comercio: a.comercio.id, p_codigo: limpio });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos revisar el código. Probá de nuevo." };
  const fila = data?.[0];
  if (!fila) return { error: "El código no es correcto." };
  return { rol: fila.rol, hasta: fila.hasta };
}

export async function bloquear(): Promise<void> {
  const { a, supabase } = await comercio();
  await supabase.rpc("bloquear", { p_comercio: a.comercio.id });
}

// Solo el dueño: crear o cambiar un código (vacío = borrarlo).
export async function fijarCodigo(_: { error?: string; ok?: string }, d: FormData): Promise<{ error?: string; ok?: string }> {
  const { a, supabase } = await comercio();
  if (a.rol !== "dueno") return { error: "Solo el dueño puede cambiar los códigos." };
  const rol = d.get("rol") === "encargado" ? "encargado" : "dueno";
  const borrar = d.get("borrar") === "1";
  const codigo = String(d.get("codigo") ?? "").replace(/\D/g, "");
  const repetido = String(d.get("repetido") ?? "").replace(/\D/g, "");
  if (!borrar) {
    if (!codigoValido(codigo)) return { error: "El código tiene que tener de 4 a 8 números." };
    if (codigo !== repetido) return { error: "Los dos códigos que escribiste no son iguales." };
  }
  const { error } = await supabase.rpc("fijar_codigo", { p_comercio: a.comercio.id, p_rol: rol, p_codigo: borrar ? null : codigo });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos guardar el código. Probá de nuevo." };
  refresh();
  const quien = rol === "dueno" ? "del dueño" : "del encargado";
  return { ok: borrar ? `Borramos el código ${quien}.` : `Listo: guardamos el código ${quien}.` };
}

export async function fijarExigir(_: { error?: string; ok?: string }, d: FormData): Promise<{ error?: string; ok?: string }> {
  const { a, supabase } = await comercio();
  if (a.rol !== "dueno") return { error: "Solo el dueño puede elegir qué pide código." };
  const validas = new Set(ACCIONES_CODIGO.map((x) => x.v));
  const acciones = [...new Set(d.getAll("exigir").map(String))].filter((x): x is AccionCodigo => validas.has(x as AccionCodigo));
  const { error } = await supabase.rpc("fijar_exigir", { p_comercio: a.comercio.id, p_acciones: acciones });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos guardar. Probá de nuevo." };
  refresh();
  return { ok: "Cambios guardados." };
}
