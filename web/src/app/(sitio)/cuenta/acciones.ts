"use server";

import { createClient } from "@supabase/supabase-js";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";

export type EstadoBaja = { error?: string };

const ACTIVAS = ["pendiente", "alternativa", "aceptada"] as const;

// Borra la cuenta del usuario y todo lo suyo (perfil, comercios, productos,
// reservas y reseñas). La base vuelve a controlar las reservas activas en
// borrar_mi_cuenta; acá se revisan antes para no borrar fotos en vano.
export async function borrarCuenta(_: EstadoBaja, d: FormData): Promise<EstadoBaja> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?siguiente=/cuenta");
  if (String(d.get("confirmacion") ?? "").trim().toUpperCase() !== "BORRAR") {
    return { error: "Escribí BORRAR para confirmar." };
  }

  const supabase = await supabaseServidor();
  const { data: comercios } = await supabase.from("comercios").select("id").eq("dueno_id", usuario.id);
  const ids = (comercios ?? []).map((c) => c.id);

  const [{ count: comoComprador }, { count: comoComercio }] = await Promise.all([
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comprador_id", usuario.id).in("estado", ACTIVAS),
    ids.length
      ? supabase.from("reservas").select("id", { count: "exact", head: true }).in("comercio_id", ids).in("estado", ACTIVAS)
      : Promise.resolve({ count: 0 }),
  ]);
  if (comoComprador) return { error: "Tenés reservas activas. Cancelalas desde Mis reservas antes de borrar la cuenta." };
  if (comoComercio) return { error: "Tu comercio tiene reservas activas. Respondelas o marcalas como retiradas antes de borrar la cuenta." };

  // Fotos de productos: cada comercio tiene su carpeta en el bucket "productos".
  for (const id of ids) {
    const { data: fotos } = await supabase.storage.from("productos").list(String(id), { limit: 1000 });
    if (fotos?.length) await supabase.storage.from("productos").remove(fotos.map((f) => `${id}/${f.name}`));
  }

  // Foto de perfil: carpeta <id del usuario> en el bucket "perfiles".
  const { data: fotosPerfil } = await supabase.storage.from("perfiles").list(usuario.id, { limit: 100 });
  if (fotosPerfil?.length) await supabase.storage.from("perfiles").remove(fotosPerfil.map((f) => `${usuario.id}/${f.name}`));

  const { error } = await supabase.rpc("borrar_mi_cuenta");
  if (error) {
    return { error: error.code === "P0001" ? error.message : "No pudimos borrar la cuenta. Probá de nuevo en un rato." };
  }
  await supabase.auth.signOut();
  redirect("/");
}

export type EstadoPerfil = { error?: string; ok?: string; campos?: Record<string, string> };

// Teléfono del perfil. El nombre no se cambia desde acá (supabase/66_datos_protegidos.sql).
export async function guardarPerfil(_: EstadoPerfil, d: FormData): Promise<EstadoPerfil> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?siguiente=/cuenta");
  const telefono = String(d.get("telefono") ?? "").trim();
  const campos: Record<string, string> = {};
  const digitos = telefono.replace(/\D/g, "");
  if (telefono && digitos.length < 10) {
    campos.telefono = `El teléfono tiene ${digitos.length} números y tienen que ser al menos 10: código de área + número, por ejemplo 11 2345 6789.`;
  }
  if (Object.keys(campos).length) return { campos, error: "Revisá los datos marcados en rojo." };

  const supabase = await supabaseServidor();
  const { error } = await supabase.from("perfiles").update({ telefono: telefono || null }).eq("id", usuario.id);
  if (error) {
    console.error("[perfil]", error.code, error.message);
    return { error: "No pudimos guardar tus datos. Revisá tu conexión y probá de nuevo." };
  }
  refresh();
  return { ok: "Tus datos quedaron guardados." };
}

// Foto de perfil ya subida a Storage (perfiles/<id>/…), o null para quitarla.
export async function guardarFotoPerfil(url: string | null): Promise<{ error?: string }> {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?siguiente=/cuenta");
  const carpeta = `/storage/v1/object/public/perfiles/${usuario.id}/`;
  if (url && !url.startsWith(`${process.env.NEXT_PUBLIC_SUPABASE_URL}${carpeta}`)) return { error: "Esa foto no es tuya." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("perfiles").update({ foto_url: url }).eq("id", usuario.id);
  if (error) {
    console.error("[foto perfil]", error.code, error.message);
    return {
      error: error.message.includes("foto_url")
        ? "La foto de perfil todavía no está activada en VeciRed. Probá más tarde."
        : "No pudimos guardar la foto. Probá de nuevo.",
    };
  }
  refresh();
  return {};
}

// ¿Es la contraseña de la cuenta? Se prueba con una conexión aparte, para no
// tocar la sesión abierta.
async function claveCorrecta(email: string, password: string): Promise<{ error?: string }> {
  const aparte = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error } = await aparte.auth.signInWithPassword({ email, password });
  if (!error) {
    await aparte.auth.signOut({ scope: "local" });
    return {};
  }
  const m = error.message.toLowerCase();
  if (m.includes("invalid login credentials")) return { error: "Esa no es tu contraseña actual." };
  if (m.includes("rate limit")) return { error: "Hubo demasiados intentos. Esperá unos minutos y probá de nuevo." };
  console.error("[clave actual]", error.code, error.message);
  return { error: "No pudimos revisar la contraseña. Probá de nuevo en un rato." };
}

export async function cambiarContrasena(_: EstadoPerfil, d: FormData): Promise<EstadoPerfil> {
  const actual = String(d.get("actual") ?? "");
  const nueva = String(d.get("nueva") ?? "");
  const campos: Record<string, string> = {};
  if (!actual) campos.actual = "Escribí tu contraseña actual.";
  if (nueva.length < 8) campos.nueva = "La contraseña nueva tiene que tener al menos 8 caracteres.";
  else if (nueva === actual) campos.nueva = "Elegí una contraseña distinta de la actual.";
  if (!campos.nueva && nueva !== String(d.get("repetida") ?? "")) campos.repetida = "Las dos contraseñas no coinciden.";
  if (Object.keys(campos).length) return { campos, error: "Revisá los datos marcados en rojo." };

  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) redirect("/ingresar?siguiente=/cuenta");
  const revision = await claveCorrecta(data.user.email, actual);
  if (revision.error) return { campos: { actual: revision.error }, error: revision.error };
  const { error } = await supabase.auth.updateUser({ password: nueva });
  if (error) {
    console.error("[cambiar contraseña]", error.code, error.message);
    if (error.code === "same_password") return { campos: { nueva: "Elegí una contraseña distinta de la actual." }, error: "Revisá la contraseña nueva." };
    if (error.code === "weak_password") return { campos: { nueva: "Esa contraseña es muy fácil de adivinar. Elegí otra." }, error: "Revisá la contraseña nueva." };
    return { error: "No pudimos cambiar la contraseña. Salí, volvé a ingresar y probá de nuevo." };
  }
  if (d.get("cerrar_otras") === "on") await supabase.auth.signOut({ scope: "others" });
  return { ok: "Tu contraseña nueva ya quedó guardada." };
}

export async function cambiarMail(_: EstadoPerfil, d: FormData): Promise<EstadoPerfil> {
  const email = String(d.get("email") ?? "").trim().toLowerCase();
  const actual = String(d.get("actual") ?? "");
  const supabase = await supabaseServidor();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) redirect("/ingresar?siguiente=/cuenta");
  const campos: Record<string, string> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) campos.email = "Revisá el mail: le falta la @ o el dominio (por ejemplo, nombre@gmail.com).";
  else if (email === data.user.email.toLowerCase()) campos.email = "Ese ya es el mail de tu cuenta.";
  if (!actual) campos.actual = "Escribí tu contraseña.";
  if (Object.keys(campos).length) return { campos, error: "Revisá los datos marcados en rojo." };

  const revision = await claveCorrecta(data.user.email, actual);
  if (revision.error) return { campos: { actual: revision.error }, error: revision.error };
  const h = await headers();
  const origen = h.get("origin") ?? `https://${h.get("host")}`;
  const { error } = await supabase.auth.updateUser({ email }, { emailRedirectTo: `${origen}/auth/callback?siguiente=${encodeURIComponent("/cuenta?mail=1")}` });
  if (error) {
    console.error("[cambiar mail]", error.code, error.message);
    if (error.code === "email_exists") return { campos: { email: "Ya hay una cuenta con ese mail." }, error: "Revisá el mail." };
    if (error.code === "email_address_invalid") return { campos: { email: "Ese mail no parece válido." }, error: "Revisá el mail." };
    if (error.code?.includes("rate_limit")) return { error: "Hubo demasiados intentos. Esperá unos minutos y probá de nuevo." };
    return { error: "No pudimos mandar el mail de confirmación. Probá de nuevo en un rato." };
  }
  refresh();
  return { ok: "Te mandamos el mail para confirmar el cambio." };
}

// Vuelve a publicar el comercio que se había dado de baja (la cuenta vuelve a
// ser de comerciante).
export async function reactivarComercio() {
  if (!(await usuarioActual())) redirect("/ingresar?siguiente=/cuenta");
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("reactivar_mi_comercio");
  if (error) redirect(`/cuenta?error=${encodeURIComponent(error.code === "P0001" ? error.message : "No pudimos reactivar el comercio. Probá de nuevo.")}`);
  redirect("/panel");
}

// Preferencia de mails: "importantes" o "ninguno".
export async function guardarAvisosMail(valor: string): Promise<{ error?: string }> {
  if (valor !== "importantes" && valor !== "ninguno") return { error: "Opción no válida." };
  const u = await usuarioActual();
  if (!u) return { error: "Ingresá a tu cuenta." };
  const supabase = await supabaseServidor();
  const { error } = await supabase.from("perfiles").update({ avisos_mail: valor }).eq("id", u.id);
  if (error) return { error: "No pudimos guardar. Probá de nuevo." };
  refresh();
  return {};
}
