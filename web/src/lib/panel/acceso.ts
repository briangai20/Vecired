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

// Quién entra al panel y qué puede ver. Por ahora solo el dueño (cada comercio
// tiene uno). Cuando esté la tabla del equipo, acá se suman encargados y
// empleados con sus permisos; las páginas no cambian.
export const accesoPanel = cache(async (): Promise<{ acceso: Acceso } | { falta: "sesion" | "rol" | "comercio" | "baja"; usuario?: Usuario }> => {
  const usuario = await usuarioActual();
  if (!usuario) return { falta: "sesion" };
  if (usuario.rol !== "comerciante") return { falta: "rol", usuario };
  const supabase = await supabaseServidor();
  const { data: comercio } = await supabase.from("comercios").select("*").eq("dueno_id", usuario.id).order("id").limit(1).maybeSingle();
  if (!comercio) return { falta: "comercio", usuario };
  if (comercio.dado_de_baja_en) return { falta: "baja", usuario };
  const rol: Rol = "dueno";
  return {
    acceso: {
      usuario,
      comercio,
      rol,
      permisos: PERMISOS_ROL[rol],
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
