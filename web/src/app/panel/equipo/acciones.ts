"use server";

import { refresh } from "next/cache";
import { avisarInvitacion } from "@/lib/avisos";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type EstadoEquipo = { error?: string; ok?: string };

const PERMISOS = ["productos", "numeros", "comercio"] as const;
const leerPermisos = (d: FormData) => d.getAll("permisos").map(String).filter((x) => (PERMISOS as readonly string[]).includes(x));
const rolDe = (d: FormData) => (d.get("rol") === "encargado" ? "encargado" : "empleado");

async function soloDueno() {
  const r = await accesoPanel();
  if ("falta" in r || !puede(r.acceso, "equipo")) throw new Error("Solo el dueño maneja el equipo");
  return { acceso: r.acceso, supabase: await supabaseServidor() };
}

// Los mensajes "P0001" los escribe la base en castellano.
const motivo = (e: { message: string; code?: string }) => (e.code === "P0001" ? e.message : "No pudimos guardar el cambio. Probá de nuevo.");

export async function invitar(_: EstadoEquipo, d: FormData): Promise<EstadoEquipo> {
  const { acceso, supabase } = await soloDueno();
  const email = String(d.get("email") ?? "").trim();
  if (!email) return { error: "Escribí el mail de la persona." };
  const rol = rolDe(d);
  const permisos = leerPermisos(d);
  const { data, error } = await supabase.rpc("invitar_miembro", { p_comercio: acceso.comercio.id, p_email: email, p_rol: rol, p_permisos: permisos });
  if (error) return { error: motivo(error) };
  const yaTieneCuenta = data === "agregado";
  // El mail con la invitación (si no sale, la invitación igual quedó hecha).
  await avisarInvitacion({ email, comercio: acceso.comercio.nombre, quien: acceso.usuario.nombre || null, rol, permisos, yaTieneCuenta });
  refresh();
  return {
    ok: yaTieneCuenta
      ? `Listo: ${email} ya es parte del equipo. Le avisamos por mail y en VeciRed.`
      : `Invitamos a ${email} y le mandamos un mail. Cuando cree su cuenta en VeciRed con ese mail, entra sola al equipo.`,
  };
}

export async function cambiar(d: FormData) {
  const { supabase } = await soloDueno();
  const { error } = await supabase.rpc("cambiar_miembro", { p_miembro: Number(d.get("id")), p_rol: rolDe(d), p_permisos: leerPermisos(d) });
  if (error) throw new Error(motivo(error));
  refresh();
}

export async function quitar(d: FormData) {
  const { supabase } = await soloDueno();
  const id = Number(d.get("id"));
  const { error } = d.get("tipo") === "invitacion" ? await supabase.rpc("cancelar_invitacion", { p_invitacion: id }) : await supabase.rpc("quitar_miembro", { p_miembro: id });
  if (error) throw new Error(motivo(error));
  refresh();
}
