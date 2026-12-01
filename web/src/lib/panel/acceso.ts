import "server-only";
import { cache } from "react";
import { usuarioActual, type Usuario } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { Tabla } from "@/lib/supabase/tipos";
import { PLANES, type Funcion, type Permiso, type Plan, type Seccion } from "./secciones";

export type Rol = "dueno" | "encargado" | "empleado";
export const NOMBRE_ROL: Record<Rol, string> = { dueno: "Dueño", encargado: "Encargado", empleado: "Empleado" };

// Qué puede hacer cada rol. El dueño todo; a los demás, el dueño les podrá
// sumar permisos sueltos (por ejemplo, que un encargado vea los números).
const PERMISOS_ROL: Record<Rol, Permiso[]> = {
  dueno: ["vender", "productos", "numeros", "comercio", "equipo", "plan"],
  encargado: ["vender", "productos"],
  empleado: ["vender"],
};

export type Acceso = {
  usuario: Usuario;
  comercio: Tabla<"comercios">;
  rol: Rol;
  permisos: Permiso[];
  plan: Plan;
  enPrueba: boolean; // piloto: todo incluido y sin cobrar
};

// Quién entra al panel y qué puede ver: el dueño del comercio o alguien de su
// equipo (encargado o empleado, con los permisos que le dio el dueño). La base
// controla lo mismo con puede_en (supabase/31_equipo.sql).
export const accesoPanel = cache(async (): Promise<{ acceso: Acceso } | { falta: "sesion" | "rol" | "comercio" | "baja"; usuario?: Usuario }> => {
  const usuario = await usuarioActual();
  if (!usuario) return { falta: "sesion" };
  const supabase = await supabaseServidor();
  const [{ data: propio }, { data: miembro }] = await Promise.all([
    usuario.rol === "comerciante"
      ? supabase.from("comercios").select("*").eq("dueno_id", usuario.id).order("id").limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase.from("comercio_miembros").select("rol, permisos, comercio:comercios(*)").eq("usuario_id", usuario.id).order("id").limit(1).maybeSingle(),
  ]);
  let comercio = propio;
  let rol: Rol = "dueno";
  let permisos: Permiso[] = PERMISOS_ROL.dueno;
  if (!comercio && miembro?.comercio && !miembro.comercio.dado_de_baja_en) {
    comercio = miembro.comercio;
    rol = miembro.rol;
    // Lo de su rol más lo que el dueño le sumó (nunca equipo ni plan).
    permisos = [...new Set([...PERMISOS_ROL[rol], ...(miembro.permisos as Permiso[]).filter((x) => ["productos", "numeros", "comercio"].includes(x))])];
  }
  if (!comercio) return { falta: usuario.rol === "comerciante" ? "comercio" : "rol", usuario };
  if (comercio.dado_de_baja_en) return { falta: "baja", usuario };
  return {
    acceso: {
      usuario,
      comercio,
      rol,
      permisos,
      // Durante el piloto, todos los comercios tienen el Pro gratis.
      plan: "pro",
      enPrueba: true,
    },
  };
});

export const puede = (a: Acceso, p?: Permiso) => !p || a.permisos.includes(p);
export const incluye = (a: Acceso, f?: Funcion) => !f || PLANES[a.plan].funciones.includes(f);

// Cómo se ve cada sección para esta persona: disponible, sin permiso o fuera del plan.
export function estadoSeccion(a: Acceso, s: Seccion): "ok" | "sin-permiso" | "fuera-del-plan" {
  if (!puede(a, s.permiso)) return "sin-permiso";
  if (!incluye(a, s.funcion)) return "fuera-del-plan";
  return "ok";
}
