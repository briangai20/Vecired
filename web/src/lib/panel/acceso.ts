import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { usuarioActual, type Usuario } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { Tabla } from "@/lib/supabase/tipos";
import { formatosDe, type FormatoBalanza } from "./balanza";
import { seccionApagada, usaFuncion } from "./modulos";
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

// Los locales en los que trabaja la persona (sus sucursales, o los comercios
// de los que es parte del equipo). El panel muestra uno a la vez: el elegido
// queda en esta cookie (ver app/panel/sucursales/acciones.ts).
export const COOKIE_LOCAL = "vecired_local";
// Equipo fijo: la compu o el celular de un local queda atado a esa sucursal.
// Ahí no se puede cambiar de local; para liberarlo hace falta el código del
// dueño (ver app/panel/sucursales/acciones.ts).
export const COOKIE_EQUIPO = "vecired_equipo";
export type Local = { id: number; nombre: string; direccion: string; rol: Rol; propio: boolean };

export type Acceso = {
  usuario: Usuario;
  comercio: Tabla<"comercios">;
  locales: Local[]; // a los que puede cambiar desde este equipo (solo el actual si está fijo)
  fijo: boolean; // este equipo está fijo en el local actual
  rol: Rol;
  permisos: Permiso[];
  funciones: string[] | null; // las que eligió en "Mi gestión" (null: todavía no eligió, ve todas)
  redondeo: number; // de a cuánto redondea en efectivo (0: no usa esa función)
  balanza: FormatoBalanza[]; // cómo son las etiquetas de su balanza (vacío: no usa esa función o falta configurarla)
  gestionDesde: string | null; // cuándo eligió por última vez
  plan: Plan;
  ingresoHasta: string | null; // equipo: cuándo termina su horario de ingreso (null: sin límite)
  enPrueba: boolean; // piloto: todo incluido y sin cobrar
};

// Quién entra al panel y qué puede ver: el dueño del comercio o alguien de su
// equipo (encargado o empleado, con los permisos que le dio el dueño). La base
// controla lo mismo con puede_en (supabase/31_equipo.sql). El equipo, además,
// entra solo en el horario del local (supabase/69): fuera de hora, "horario".
export type FueraDeHora = { comercio: { id: number; nombre: string; direccion: string }; abre: string | null; locales: Local[] };
export const accesoPanel = cache(async (): Promise<{ acceso: Acceso } | { falta: "sesion" | "rol" | "comercio" | "baja"; usuario?: Usuario } | { falta: "horario"; usuario: Usuario; fuera: FueraDeHora }> => {
  const usuario = await usuarioActual();
  if (!usuario) return { falta: "sesion" };
  const supabase = await supabaseServidor();
  const [{ data: propios }, { data: miembros }, { data: gestiones }, tarro, { data: ingresos }] = await Promise.all([
    usuario.rol === "comerciante" ? supabase.from("comercios").select("*").eq("dueno_id", usuario.id).order("id") : Promise.resolve({ data: [] as Tabla<"comercios">[] }),
    supabase.from("comercio_miembros").select("rol, permisos, comercio:comercios(*)").eq("usuario_id", usuario.id).order("id"),
    // Qué funciones usa cada local (supabase/58_gestion_por_comercio.sql).
    supabase.from("gestion_comercio").select("comercio_id, funciones, redondeo, balanza, actualizado_en"),
    cookies(),
    // En los comercios donde es del equipo: ¿puede entrar ahora?
    supabase.rpc("mis_ingresos"),
  ]);
  // Sus locales abiertos primero (en el orden en que los creó) y después los
  // comercios donde es parte del equipo.
  const opciones: { comercio: Tabla<"comercios">; rol: Rol; permisos: Permiso[] }[] = [
    ...(propios ?? []).filter((c) => !c.dado_de_baja_en).map((comercio) => ({ comercio, rol: "dueno" as Rol, permisos: PERMISOS_ROL.dueno })),
    ...(miembros ?? [])
      .filter((m) => m.comercio && !m.comercio.dado_de_baja_en && !(propios ?? []).some((c) => c.id === m.comercio!.id))
      .map((m) => ({
        comercio: m.comercio!,
        rol: m.rol,
        // Lo de su rol más lo que el dueño le sumó (nunca equipo ni plan).
        permisos: [...new Set([...PERMISOS_ROL[m.rol], ...(m.permisos as Permiso[]).filter((x) => ["productos", "numeros", "comercio"].includes(x))])],
      })),
  ];
  // Fuera de hora, un comercio sin publicar ni siquiera se puede leer: sus datos vienen de mis_ingresos.
  const cerrados = (ingresos ?? []).filter((i) => !i.puede);
  const cookieFija = Number(tarro.get(COOKIE_EQUIPO)?.value);
  const cookieLocal = Number(tarro.get(COOKIE_LOCAL)?.value);
  const abiertas = opciones.filter((o) => !cerrados.some((x) => x.comercio_id === o.comercio.id));
  const fijo = cookieFija && [...opciones.map((o) => o.comercio.id), ...cerrados.map((x) => x.comercio_id)].includes(cookieFija);
  const cerrado = cerrados.find((x) => x.comercio_id === (fijo ? cookieFija : cookieLocal)) ?? (abiertas.length ? undefined : cerrados[0]);
  if (cerrado) {
    const locales: Local[] = [
      ...opciones.map((o) => ({ id: o.comercio.id, nombre: o.comercio.nombre, direccion: o.comercio.direccion, rol: o.rol, propio: o.rol === "dueno" })),
      ...cerrados.filter((x) => !opciones.some((o) => o.comercio.id === x.comercio_id)).map((x) => ({ id: x.comercio_id, nombre: x.nombre, direccion: x.direccion, rol: "empleado" as Rol, propio: false })),
    ];
    return { falta: "horario", usuario, fuera: { comercio: { id: cerrado.comercio_id, nombre: cerrado.nombre, direccion: cerrado.direccion }, abre: cerrado.abre, locales: fijo ? [] : locales } };
  }
  if (!opciones.length) {
    if ((propios ?? []).length) return { falta: "baja", usuario };
    return { falta: usuario.rol === "comerciante" ? "comercio" : "rol", usuario };
  }
  const fijado = opciones.find((o) => o.comercio.id === cookieFija);
  const gestionDe = (id: number) => gestiones?.find((g) => g.comercio_id === id);
  const { comercio, rol, permisos } = fijado ?? opciones.find((o) => o.comercio.id === cookieLocal) ?? abiertas[0];
  return {
    acceso: {
      usuario,
      comercio,
      locales: (fijado ? [fijado] : opciones).map((o) => ({ id: o.comercio.id, nombre: o.comercio.nombre, direccion: o.comercio.direccion, rol: o.rol, propio: o.rol === "dueno" })),
      fijo: !!fijado,
      rol,
      permisos,
      funciones: gestionDe(comercio.id)?.funciones ?? null,
      redondeo: usaFuncion(gestionDe(comercio.id)?.funciones ?? null, "redondeo") ? (gestionDe(comercio.id)?.redondeo ?? 0) : 0,
      balanza: usaFuncion(gestionDe(comercio.id)?.funciones ?? null, "balanza") ? formatosDe(gestionDe(comercio.id)?.balanza) : [],
      gestionDesde: gestionDe(comercio.id)?.actualizado_en ?? null,
      // Durante el piloto, todos los comercios tienen el Pro gratis.
      plan: "pro",
      ingresoHasta: rol === "dueno" ? null : (ingresos?.find((i) => i.comercio_id === comercio.id)?.hasta ?? null),
      enPrueba: true,
    },
  };
});

export const puede = (a: Acceso, p?: Permiso) => !p || a.permisos.includes(p);
export const incluye = (a: Acceso, f?: Funcion) => !f || PLANES[a.plan].funciones.includes(f);

// ¿El comercio usa esta función de "Mi gestión"? (ids de lib/panel/modulos.ts)
export const usa = (a: Acceso, modulo: string) => usaFuncion(a.funciones, modulo);

// Cómo se ve cada sección para esta persona: disponible, sin permiso, apagada
// por el comercio en "Mi gestión" o fuera del plan.
export type EstadoSeccion = "ok" | "sin-permiso" | "apagada" | "fuera-del-plan";
export function estadoSeccion(a: Acceso, s: Seccion): EstadoSeccion {
  if (!puede(a, s.permiso)) return "sin-permiso";
  if (seccionApagada(a.funciones, s.id)) return "apagada";
  if (!incluye(a, s.funcion)) return "fuera-del-plan";
  return "ok";
}
