import "server-only";
import { connection } from "next/server";
import { cache } from "react";
import { supabaseServidor } from "./supabase/servidor";
import type { Enum } from "./supabase/tipos";

export type Usuario = {
  id: string;
  email: string;
  nombre: string;
  rol: Enum<"rol_usuario">;
  /** Administra VeciRed: aprueba comercios en /admin. */
  admin: boolean;
  /** Es parte del equipo de un comercio (encargado o empleado): entra al panel. */
  equipo: boolean;
};

// Usuario con sesión iniciada, o null. Se lee una vez por pedido.
export const usuarioActual = cache(async (): Promise<Usuario | null> => {
  // La sesión siempre se lee en el pedido (Supabase compara su vencimiento con la hora actual).
  await connection();
  const supabase = await supabaseServidor();
  // getClaims verifica la firma de la sesión acá mismo (claves ES256 de
  // Supabase), sin el viaje al servidor de Auth que hacía getUser en cada
  // página: el panel responde más rápido.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  const user = { id: claims.sub, email: typeof claims.email === "string" ? claims.email : "" };
  const [{ data: perfil }, { data: admin }, { count: equipo }] = await Promise.all([
    supabase.from("perfiles").select("nombre, rol").eq("id", user.id).maybeSingle(),
    supabase.rpc("es_admin"),
    supabase.from("comercio_miembros").select("id", { count: "exact", head: true }).eq("usuario_id", user.id),
  ]);
  return {
    id: user.id,
    email: user.email,
    nombre: perfil?.nombre ?? "",
    rol: perfil?.rol ?? "comprador",
    admin: admin === true,
    equipo: (equipo ?? 0) > 0,
  };
});
