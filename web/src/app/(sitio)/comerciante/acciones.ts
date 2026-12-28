"use server";

import { refresh } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { avisarParaRevisar, avisarReserva, type Evento } from "@/lib/avisos";
import { usuarioActual } from "@/lib/sesion";
import { anotarDevueltaAparte, devolverCobro } from "@/lib/mercadopago/cobros";
import { cobrarReserva, soltarDeReservas } from "@/lib/mercadopago/reservas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ultimosCostos } from "@/lib/panel/consultas";
import { emparejar, MAX_FILAS, nombreNormal, type FilaProducto } from "@/lib/importar";
import { cuitValido, soloDigitos } from "@/lib/cuit";
import { errorWhatsapp, numeroWhatsapp } from "@/lib/whatsapp";
import { usuarioInstagram } from "@/lib/instagram";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { fechaAR, totalReserva } from "@/lib/formato";
import { limpiarFrases } from "@/lib/respuestas-rapidas";
import { MAX_HISTORIAL, type ReservaVieja } from "@/lib/panel/historial-reservas";
import { mensajeCodigo } from "@/lib/panel/codigos";
import { usaFuncion } from "@/lib/panel/modulos";
import { esAlicuota } from "@/lib/arca/iva";
import { ajustar, limpiarCantidad, redondear3, unidadDe, vaSuelto } from "@/lib/panel/peso";
import { guardarLocal } from "@/app/panel/sucursales/acciones";
import { COOKIE_LOCAL } from "@/lib/panel/acceso";
import type { Enum, TablesInsert, TablesUpdate } from "@/lib/supabase/tipos";

// Un comprador pasa su cuenta a comerciante para sumar su comercio (sigue
// pudiendo reservar como cualquier vecino).
export async function pasarAComerciante() {
  if (!(await usuarioActual())) redirect("/ingresar?siguiente=/comerciante");
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("pasar_a_comerciante");
  if (error) {
    console.error("[pasar a comerciante]", error.message);
    redirect(`/comerciante?error=${encodeURIComponent("No pudimos cambiar tu cuenta. Probá de nuevo en un rato.")}`);
  }
  redirect("/comerciante");
}

// "campos": qué campo está mal y por qué (el formulario los marca en rojo).
export type Estado = { error?: string; ok?: string; campos?: Record<string, string> };

// Traduce lo que responde la base a algo que el comerciante entienda.
function explicarError(error: { message: string; code?: string }, que: string) {
  const m = error.message.toLowerCase();
  console.error(`[guardar ${que}]`, error.code, error.message);
  const codigo = mensajeCodigo(error.message);
  if (codigo) return codigo;
  if (error.code === "P0001") return error.message;
  // Columna o tabla que todavía no existe (falta aplicar supabase/13_logo_y_verificacion.sql).
  if (["42703", "PGRST204", "42P01", "PGRST205"].includes(error.code ?? "") || m.includes("logo_url") || m.includes("verificaciones_comercio")) {
    return `No pudimos guardar ${que}: la carga del logo y de los datos de verificación todavía no está activada en VeciRed. Ya estamos trabajando en eso; mientras tanto, quitá el logo y la foto, y dejá vacíos el CUIT y las redes para guardar el resto.`;
  }
  if (error.code === "42501" || m.includes("permission") || m.includes("row-level security")) {
    return `No pudimos guardar ${que} porque tu sesión no tiene permiso sobre este comercio. Salí y volvé a ingresar con la cuenta del dueño.`;
  }
  if (error.code === "23514") {
    if (m.includes("cuit")) return "El CUIT tiene que tener exactamente 11 números.";
    if (m.includes("nombre")) return "El nombre del comercio no puede quedar vacío.";
    return `Algún dato de ${que} no tiene el formato correcto. Revisalo y probá de nuevo.`;
  }
  if (m.includes("fetch failed") || m.includes("network") || m.includes("timeout")) {
    return `No pudimos guardar ${que} porque se cortó la conexión. Revisá tu internet y apretá Guardar de nuevo.`;
  }
  return `No pudimos guardar ${que}. Probá de nuevo en un rato; si sigue pasando, escribinos y contanos este detalle: "${error.message}".`;
}

const texto = (d: FormData, k: string) => String(d.get(k) ?? "").trim();
const opcional = (d: FormData, k: string) => texto(d, k) || null;
// Los campos numéricos del formulario (type="number") ya llegan con punto decimal.
function numero(d: FormData, k: string) {
  const v = texto(d, k);
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

// Todas las acciones exigen sesión del dueño o de alguien de su equipo. Qué
// puede hacer cada uno lo controlan las reglas de la base (puede_en, RLS).
async function comerciante() {
  const u = await usuarioActual();
  if (!u) redirect("/ingresar?siguiente=/panel");
  if (u.rol !== "comerciante" && !u.equipo) throw new Error("Solo los comercios y su equipo pueden hacer esto");
  return supabaseServidor();
}

// Lee el horario semanal del formulario (ver horario-semanal.tsx) y lo valida.
function leerHorario(d: FormData): { franjas: { dia: number; abre: string; cierra: string }[] } | { error: string } {
  const NOMBRES = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
  const hora = (k: string) => (/^\d{2}:\d{2}$/.test(texto(d, k)) ? texto(d, k) : "");
  const franjas: { dia: number; abre: string; cierra: string }[] = [];
  for (let dia = 0; dia < 7; dia++) {
    if (d.get(`h${dia}on`) !== "on") continue;
    const [a1, c1, a2, c2] = [hora(`h${dia}a1`), hora(`h${dia}c1`), hora(`h${dia}a2`), hora(`h${dia}c2`)];
    if (!a1 || !c1 || a1 === c1) return { error: `Revisá el horario del ${NOMBRES[dia]}: poné a qué hora abrís y a qué hora cerrás.` };
    franjas.push({ dia, abre: a1, cierra: c1 });
    if (a2 || c2) {
      if (!a2 || !c2 || a2 === c2) return { error: `Revisá el horario de la tarde del ${NOMBRES[dia]}.` };
      if (c1 < a1 || a2 < c1) return { error: `El ${NOMBRES[dia]}, la segunda franja tiene que empezar después de que cerrás al mediodía.` };
      franjas.push({ dia, abre: a2, cierra: c2 });
    }
  }
  if (!franjas.length) return { error: "Marcá al menos un día en que abre tu comercio (tildá el casillero del día y poné el horario)." };
  return { franjas };
}

export async function cancelarCambioNombre(comercio: number): Promise<{ error?: string }> {
  const supabase = await comerciante();
  const { error } = await supabase.rpc("cancelar_cambio_nombre", { p_comercio: comercio });
  if (error) return { error: explicarError(error, "el cambio de nombre") };
  refresh();
  return {};
}

// El historial del panel: las reservas terminadas del comercio, de la más nueva
// a la más vieja. Qué se puede ver lo decide la base (RLS).
export async function historialReservas(comercio: number): Promise<ReservaVieja[] | null> {
  const supabase = await comerciante();
  const { data, error } = await supabase
    .from("reservas")
    .select("id, producto_nombre, cantidad, precio_unitario, descuento, estado, creada_en, nota, comprador:perfiles!reservas_comprador_id_fkey(nombre)")
    .eq("comercio_id", Number(comercio) || 0)
    .not("estado", "in", "(pendiente,alternativa,aceptada)")
    .order("creada_en", { ascending: false })
    .limit(MAX_HISTORIAL);
  if (error) {
    console.error("[historial de reservas]", error.code, error.message);
    return null;
  }
  return data.map((r) => ({ id: r.id, producto: r.producto_nombre, cantidad: r.cantidad, cliente: r.comprador?.nombre || "Cliente", estado: r.estado, total: totalReserva(r), creada: r.creada_en, nota: r.nota }));
}

export async function guardarComercio(_: Estado, d: FormData): Promise<Estado> {
  const supabase = await comerciante();
  const id = Number(texto(d, "id")) || null;
  const lat = numero(d, "lat");
  const lng = numero(d, "lng");
  const datos: TablesInsert<"comercios"> = {
    nombre: texto(d, "nombre"),
    rubro: texto(d, "rubro"),
    direccion: texto(d, "direccion"),
    zona_id: texto(d, "zona_id"),
    whatsapp: opcional(d, "whatsapp"),
    abre_feriados: d.get("abre_feriados") === "on",
    lat,
    lng,
    // El logo se sube cuando el comercio ya existe (va en su carpeta). Solo se
    // manda si cambió, así un problema con el logo no frena el resto.
    ...(d.has("logo_url") && texto(d, "logo_url") !== texto(d, "logo_url_antes") ? { logo_url: opcional(d, "logo_url") } : {}),
  };
  // Lo que se ve en su página (supabase/74_sobre_el_comercio.sql).
  const instagram = usuarioInstagram(texto(d, "instagram"));
  if (d.has("hay_sobre")) {
    const elegidos = d.getAll("medios_pago").map(String);
    datos.descripcion = texto(d, "descripcion").replace(/\s+/g, " ").slice(0, 300) || null;
    datos.medios_pago = MEDIOS_PARA_ELEGIR.map((m) => m.v as string).filter((m) => elegidos.includes(m));
    datos.instagram = instagram.usuario;
  }
  const verificacion = {
    cuit: soloDigitos(texto(d, "cuit")) || null,
    redes: opcional(d, "redes")?.slice(0, 200) ?? null,
    ...(d.has("foto_local_url") ? { foto_local_url: opcional(d, "foto_local_url") } : {}),
  };
  // Se revisa todo de una vez, para marcar juntos todos los campos que están mal.
  const campos: Record<string, string> = {};
  if (!datos.nombre) campos.nombre = "Escribí el nombre del comercio, tal como figura en el cartel.";
  if (!datos.rubro) campos.rubro = "Escribí qué vendés, por ejemplo Ferretería o Kiosco.";
  if (!datos.direccion) campos.direccion = "Escribí la calle y el número del local, por ejemplo San Martín 780.";
  else if (!/\d/.test(datos.direccion)) campos.direccion = "Falta el número de la calle, por ejemplo San Martín 780.";
  if (!datos.zona_id) campos.zona_id = "Elegí la zona donde está el local.";
  if (!numeroWhatsapp(datos.whatsapp)) campos.whatsapp = errorWhatsapp(datos.whatsapp ?? "");
  if (instagram.error) campos.instagram = instagram.error;
  const cuit = verificacion.cuit ?? "";
  if (cuit && cuit.length !== 11) {
    campos.cuit = `El CUIT tiene que tener 11 números y escribiste ${cuit.length}. Copialo de tu constancia de ARCA (ex AFIP), por ejemplo 20-12345678-9.`;
  } else if (cuit && !cuitValido(cuit)) {
    campos.cuit = "Ese CUIT no existe: el último número (el dígito verificador) no coincide con los anteriores. Revisá que no falte ni sobre ningún número.";
  }
  if (lat == null || lng == null || Number.isNaN(lat) || Number.isNaN(lng)) campos.ubicacion = "Tocá el mapa en la puerta de tu local para marcar dónde está.";
  const horario = leerHorario(d);
  if ("error" in horario) campos.horario = horario.error;
  const cuantos = Object.keys(campos).length;
  if (cuantos) {
    return {
      campos,
      error: cuantos === 1 ? Object.values(campos)[0] : `Hay ${cuantos} datos para corregir. Los marcamos en rojo: cada uno dice qué falta.`,
    };
  }
  if ("error" in horario) return { error: horario.error }; // (para TypeScript: ya se revisó arriba)

  let comercioId = id;
  // Un comercio nuevo, o uno rechazado que se corrige, queda para revisar: se avisa a los administradores.
  let paraRevisar: "nuevo" | "corregido" | null = null;
  let nombrePedido = false;
  if (id) {
    const { data: antes } = await supabase.from("comercios").select("motivo_rechazo, aprobado, nombre").eq("id", id).maybeSingle();
    // Publicado: el nombre nuevo se revisa antes de verse; el resto se guarda ya.
    const pideNombre = !!antes?.aprobado && datos.nombre !== antes.nombre;
    const { nombre, ...sinNombre } = datos;
    const { error } = await supabase.from("comercios").update(antes?.aprobado ? sinNombre : datos).eq("id", id);
    if (error) {
      const delLogo = "logo_url" in datos && error.message.includes("logo_url");
      return { error: explicarError(error, delLogo ? "el logo" : "los datos del comercio"), campos: delLogo ? { logo: "El logo no se guardó." } : undefined };
    }
    if (antes?.motivo_rechazo) paraRevisar = "corregido";
    if (pideNombre) {
      const { error: errorNombre } = await supabase.rpc("pedir_cambio_nombre", { p_comercio: id, p_nombre: nombre });
      if (errorNombre) return { error: explicarError(errorNombre, "el nombre del comercio"), campos: { nombre: "El nombre no se cambió." } };
      nombrePedido = true;
    }
  } else {
    const { data, error } = await supabase.from("comercios").insert(datos).select("id").single();
    if (error) return { error: explicarError(error, "tu comercio") };
    comercioId = data.id;
    paraRevisar = "nuevo";
  }
  if (paraRevisar) after(() => avisarParaRevisar(comercioId!, paraRevisar === "corregido"));

  // CUIT, redes y foto del frente: solo los ven el dueño y los administradores.
  // Si no cargó ninguno (ni antes ni ahora), no hay nada que guardar.
  const hayVerificacion = !!(verificacion.cuit || verificacion.redes || verificacion.foto_local_url || d.get("hay_verificacion"));
  const { error: errorVerificacion } = hayVerificacion
    ? await supabase.from("verificaciones_comercio").upsert({ comercio_id: comercioId!, ...verificacion, actualizado_en: new Date().toISOString() })
    : { error: null };

  // El horario se reemplaza entero.
  const { error: errorBorrar } = await supabase.from("horarios").delete().eq("comercio_id", comercioId!);
  const { error: errorHorario } = errorBorrar
    ? { error: errorBorrar }
    : await supabase.from("horarios").insert(horario.franjas.map((f) => ({ ...f, comercio_id: comercioId! })));
  if (errorHorario) return { error: `Guardamos los datos, pero no el horario. ${explicarError(errorHorario, "el horario")}`, campos: { horario: "Este horario no se guardó." } };
  refresh();
  // El comercio ya quedó guardado; si falló solo la verificación, se avisa cuál.
  if (errorVerificacion) {
    return {
      error: `Guardamos los datos del comercio, pero no el CUIT, las redes ni la foto del frente. ${explicarError(errorVerificacion, "esos datos")}`,
      campos: { verificacion: "Estos datos no se guardaron." },
    };
  }
  // Sucursal nueva: copia los productos del otro local (sin stock), sus
  // proveedores, tareas y seguridad, y el panel pasa a trabajar con ella.
  const sucursalDe = Number(texto(d, "sucursal_de"));
  if (!id && sucursalDe && comercioId) {
    if (d.get("copiar_productos") === "on") {
      const { error } = await supabase.rpc("copiar_catalogo", { p_origen: sucursalDe, p_destino: comercioId });
      if (error) console.error("[sucursal: copiar catálogo]", error.message);
    }
    const { error: errorEstructura } = await supabase.rpc("copiar_estructura", { p_origen: sucursalDe, p_destino: comercioId });
    if (errorEstructura) console.error("[sucursal: copiar estructura]", errorEstructura.message);
    await guardarLocal(comercioId);
    redirect("/panel/sucursales?nueva=1");
  }
  if (nombrePedido) return { ok: "Datos guardados. El nombre nuevo lo revisamos antes de que se vea: te avisamos." };
  return { ok: id ? "Datos guardados." : "¡Listo! Ya podés cargar tus productos. Publicamos tu comercio cuando lo revisemos." };
}

// Lee y limpia los datos de un producto del formulario.
function leerProducto(d: FormData) {
  const modo = (["exacto", "semaforo", "consultar", "pedido"].includes(texto(d, "modo")) ? texto(d, "modo") : "exacto") as Enum<"modo_stock">;
  const semaforo = (["hay", "poco", "no"].includes(texto(d, "semaforo")) ? texto(d, "semaforo") : null) as Enum<"semaforo"> | null;
  const precio = numero(d, "precio");
  const stock = numero(d, "stock");
  // Por unidad, kilo, metro o litro: el stock lleva decimales solo si va suelto.
  const unidad = d.has("unidad") ? unidadDe(texto(d, "unidad")) : null;
  const datos = {
    ...(unidad ? { unidad } : {}),
    nombre: texto(d, "nombre"),
    marca: opcional(d, "marca"),
    medida: opcional(d, "medida")?.slice(0, 60) ?? null,
    material: opcional(d, "material")?.slice(0, 60) ?? null,
    color: opcional(d, "color")?.slice(0, 40) ?? null,
    // Si el formulario no trae el campo (p. ej. una versión vieja de la página), no se toca.
    ...(d.has("ubicacion") ? { ubicacion: opcional(d, "ubicacion")?.replace(/\s+/g, " ").slice(0, 60) ?? null } : {}),
    // Vacío: el IVA de siempre del comercio.
    ...(d.has("iva") ? { iva: esAlicuota(texto(d, "iva")) ? texto(d, "iva") : null } : {}),
    grupo: opcional(d, "grupo"),
    descripcion: opcional(d, "descripcion"),
    codigo: opcional(d, "codigo"),
    precio: precio == null || Number.isNaN(precio) || precio < 0 ? null : precio,
    modo,
    stock: modo === "exacto" ? Math.max(0, ajustar(stock && !Number.isNaN(stock) ? stock : 0, unidad)) : null,
    semaforo: modo === "semaforo" ? (semaforo ?? "hay") : null,
    activo: d.get("activo") === "on",
  };
  return datos;
}

const errorProducto = (e: { message: string; code?: string }) =>
  mensajeCodigo(e.message) ??
  (e.message.includes("productos_stock_entero")
    ? "Para venderlo por unidad, el stock, el mínimo y el máximo tienen que ser números enteros. Corregilos en Qué reponer y probá de nuevo."
    : null) ??
  (e.code === "P0001" ? e.message : "No pudimos guardar el producto. Probá de nuevo.");

export async function guardarProducto(d: FormData) {
  const supabase = await comerciante();
  const id = Number(texto(d, "id")) || null;
  const datos = leerProducto(d);
  if (!datos.nombre) await irConError("productos", "No se guardó: el producto tiene que tener un nombre.", id);

  if (id) {
    const { error } = await supabase.from("productos").update(datos).eq("id", id);
    if (error) await irConError("productos", errorProducto(error), id);
  } else {
    const comercioId = Number(texto(d, "comercio_id"));
    // La foto ya se subió desde el formulario; solo se acepta si está en la carpeta del comercio.
    const foto = texto(d, "foto_url");
    const carpeta = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/${comercioId}/`;
    const { error } = await supabase.from("productos").insert({ ...datos, comercio_id: comercioId, foto_url: foto.startsWith(carpeta) ? foto : null });
    if (error) await irConError("productos", errorProducto(error));
  }
  refresh();
}

// "Guardar todo": guarda de una vez todos los productos que se cambiaron.
// Cada uno llega como la lista de campos de su formulario.
export async function guardarVarios(formularios: [string, string][][]): Promise<{ guardados: number; errores: string[] }> {
  const supabase = await comerciante();
  let guardados = 0;
  const errores: string[] = [];
  for (const campos of formularios.slice(0, 500)) {
    const d = new FormData();
    for (const [k, v] of campos) if (typeof k === "string" && typeof v === "string") d.append(k, v);
    const id = Number(texto(d, "id"));
    const datos = leerProducto(d);
    if (!id || !datos.nombre) continue;
    const { error } = await supabase.from("productos").update(datos).eq("id", id);
    if (error) errores.push(`${datos.nombre}: ${errorProducto(error)}`);
    else guardados++;
  }
  refresh();
  return { guardados, errores };
}

export type AccionLote = "sumar" | "fijar" | "precio" | "margen" | "minimo" | "iva" | "pausar" | "activar";

// Cambios en bloque sobre los productos tildados: sumar o restar stock,
// fijar el stock, cambiar el precio en % (redondeado al peso), pausar o activar.
export async function cambiarEnBloque(ids: number[], accion: AccionLote, valor: number, iva = ""): Promise<{ cambiados: number; salteados: number; error?: string }> {
  const supabase = await comerciante();
  const lista = [...new Set(ids.filter((n) => Number.isInteger(n) && n > 0))].slice(0, 1000);
  if (!lista.length) return { cambiados: 0, salteados: 0, error: "Tildá al menos un producto." };
  if ((accion === "sumar" || accion === "fijar" || accion === "precio") && !Number.isFinite(valor)) return { cambiados: 0, salteados: 0, error: "Poné un número." };
  if (accion === "precio" && (valor <= -90 || valor > 500)) return { cambiados: 0, salteados: 0, error: "El cambio de precio va de -90% a +500%." };
  if (accion === "margen" && (valor < 0 || valor > 1000)) return { cambiados: 0, salteados: 0, error: "El margen va de 0% a 1000%." };
  if ((accion === "minimo" || accion === "margen") && !Number.isFinite(valor)) return { cambiados: 0, salteados: 0, error: "Poné un número." };
  // Solo trae productos propios (reglas de la base).
  const { data: productos, error } = await supabase.from("productos").select("id, modo, stock, precio, comercio_id, unidad").in("id", lista);
  if (error) return { cambiados: 0, salteados: 0, error: "No pudimos leer los productos. Probá de nuevo." };
  // Precio según el costo: el precio de compra (o el último costo de una compra) + el margen.
  const costo = new Map<number, number>();
  if (accion === "margen" && productos?.length) {
    for (const [id, c] of await ultimosCostos(supabase, productos[0].comercio_id)) if (c > 0) costo.set(id, c);
  }
  let cambiados = 0;
  let salteados = 0;
  let primerError: string | undefined;
  for (const p of productos ?? []) {
    let cambios: TablesUpdate<"productos"> | null = null;
    if (accion === "pausar") cambios = { activo: false };
    else if (accion === "activar") cambios = { activo: true };
    else if (accion === "fijar") cambios = { modo: "exacto", stock: Math.max(0, ajustar(valor, p.unidad)), semaforo: null };
    else if (accion === "sumar") cambios = { modo: "exacto", stock: Math.max(0, ajustar((p.modo === "exacto" ? (p.stock ?? 0) : 0) + ajustar(valor, p.unidad), p.unidad)), semaforo: null };
    else if (accion === "precio") cambios = p.precio == null ? null : { precio: Math.max(0, Math.round(p.precio * (1 + valor / 100))) };
    else if (accion === "margen") cambios = costo.has(p.id) ? { precio: Math.round(costo.get(p.id)! * (1 + valor / 100)) } : null;
    else if (accion === "iva") cambios = { iva: esAlicuota(iva) ? iva : null };
    else if (accion === "minimo") cambios = { stock_minimo: Math.max(0, Math.min(99999, ajustar(valor, p.unidad))) };
    if (!cambios) {
      salteados++;
      continue;
    }
    const { error: e } = await supabase.from("productos").update(cambios).eq("id", p.id);
    if (e) {
      salteados++;
      primerError ??= errorProducto(e);
      // Sin código no va a poder con ninguno: se corta acá.
      if (mensajeCodigo(e.message)) break;
    } else cambiados++;
  }
  refresh();
  return { cambiados, salteados, ...(primerError && !cambiados ? { error: primerError } : {}) };
}

// "Sigue igual": confirma el stock sin cambiarlo, para que no aparezca "Stock sin confirmar".
export async function confirmarStock(d: FormData) {
  const supabase = await comerciante();
  const id = Number(texto(d, "id"));
  if (id) await supabase.from("productos").update({ actualizado_en: new Date().toISOString() }).eq("id", id);
  refresh();
}

// Si la base rechaza la acción (por ejemplo, ya no hay stock), volvemos al
// panel con el motivo. Los mensajes "P0001" los escribe la base en castellano.
async function volverConError(error: { message: string; code?: string } | null) {
  if (!error) return;
  const motivo = error.code === "P0001" ? error.message : "No pudimos guardar el cambio. Probá de nuevo.";
  await irConError("reservas", motivo);
}

// A qué pantalla del panel se vuelve después de cada acción.
const EN_PANEL_NUEVO: Record<string, string> = {
  reservas: "/panel/reservas",
  productos: "/panel/productos",
  preguntas: "/panel/preguntas",
  resenas: "/panel/resenas",
  ofertas: "/panel/ofertas",
  configuracion: "/panel/comercio",
};
async function irConError(seccion: string, motivo: string, producto?: number | null): Promise<never> {
  // "vez" cambia en cada error: así el botón de guardar sabe que este intento
  // falló; "producto" dice cuál, para mostrar el error al lado de su botón.
  redirect(`${EN_PANEL_NUEVO[seccion] ?? "/panel"}?error=${encodeURIComponent(motivo)}&vez=${Date.now().toString(36)}${producto ? `&producto=${producto}` : ""}`);
}

export async function cambiarReserva(d: FormData) {
  const supabase = await comerciante();
  const reserva = Number(texto(d, "reserva"));
  const accion = texto(d, "accion");
  if (!reserva) return;
  const rpc =
    accion === "aceptar" ? "aceptar_reserva" : accion === "rechazar" ? "rechazar_reserva" : null;
  if (!rpc) return;
  const { error } = await supabase.rpc(rpc, { p_reserva: reserva });
  await volverConError(error);
  const evento: Evento = accion === "aceptar" ? "aceptada" : "rechazada";
  after(() => avisarReserva(reserva, evento));
  await listo();
}

// El retiro se confirma con el código de 4 números que muestra el cliente.
// Devuelve el motivo si no se pudo (código incorrecto, bloqueo por intentos).
export async function confirmarRetiro(reserva: number, codigo: string): Promise<{ error?: string }> {
  const supabase = await comerciante();
  const { data, error } = await supabase.rpc("confirmar_retiro", { p_reserva: reserva, p_codigo: String(codigo).slice(0, 10) });
  if (error) return { error: "No pudimos confirmar el retiro. Probá de nuevo." };
  if (data === "COBRAR") {
    // Pagada online: recién ahora se cobra la plata retenida.
    const cobro = await cobrarReserva(reserva);
    if (cobro.error) return cobro;
  } else if (data) return { error: data };
  after(() => avisarReserva(reserva, "retirada"));
  // La pantalla muestra "Entregado" un momento y después se recarga sola.
  return {};
}

// Salida para cuando el cliente no tiene el código (solo pago en el local):
// queda registrado el motivo y al cliente le llega un aviso para reclamar.
export async function entregarSinCodigo(reserva: number, motivo: string): Promise<{ error?: string }> {
  const supabase = await comerciante();
  const m = String(motivo).trim().slice(0, 300);
  if (m.length < 5) return { error: "Contanos por qué la entregás sin código." };
  const { error } = await supabase.rpc("entregar_sin_codigo", { p_reserva: reserva, p_motivo: m });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos registrar la entrega. Probá de nuevo." };
  after(() => avisarReserva(reserva, "retirada"));
  // La pantalla muestra "Entregado" un momento y después se recarga sola.
  return {};
}

// Cancelar una reserva a la que el cliente le cambió el horario, con un
// motivo que ve el cliente (se vendió, no llego a tenerlo, etc.).
export async function cancelarReprogramada(reserva: number, motivo: string): Promise<{ error?: string }> {
  const supabase = await comerciante();
  const m = String(motivo).trim().slice(0, 300);
  if (m.length < 5) return { error: "Contale al cliente por qué la cancelás." };
  const { error } = await supabase.rpc("cancelar_reprogramada", { p_reserva: reserva, p_motivo: m });
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos cancelarla. Probá de nuevo." };
  after(() => Promise.all([avisarReserva(reserva, "rechazada"), soltarDeReservas([reserva])]));
  refresh();
  return {};
}

// Después de una acción que salió bien: actualiza el panel en el lugar. Si
// había un cartel de error en la dirección, vuelve a la pestaña sin él.
// (Antes redirigía siempre a la misma dirección, y eso no recargaba los
// datos hasta el clic siguiente.)
// "No vino": pasado su horario de retiro, el cliente no apareció. Se cierra
// la reserva (todo el pedido, si es del carrito) y el stock vuelve al instante.
export async function marcarNoVino(d: FormData) {
  const supabase = await comerciante();
  const reserva = Number(texto(d, "reserva"));
  if (!reserva) return;
  const { error } = await supabase.rpc("marcar_no_vino", { p_reserva: reserva });
  if (!error) after(() => soltarDeReservas([reserva]));
  await volverConError(error);
  await listo();
}

async function listo(seccion = "reservas") {
  const desde = (await headers()).get("referer") ?? "";
  if (desde.includes("error=")) redirect(EN_PANEL_NUEVO[seccion] ?? "/panel");
  refresh();
}

// "No lo tengo": le ofrece al cliente otros productos del catálogo.
export async function ofrecerAlternativas(d: FormData) {
  const supabase = await comerciante();
  const reserva = Number(texto(d, "reserva"));
  const productos = d.getAll("productos").map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (!reserva) return;
  if (!productos.length) await irConError("reservas", "Elegí al menos un producto para ofrecer.");
  const { error } = await supabase.rpc("ofrecer_alternativas", { p_reserva: reserva, p_productos: productos });
  await volverConError(error);
  after(() => avisarReserva(reserva, "alternativa"));
  await listo();
}

// Días que el comercio cierra por su cuenta (vacaciones, inventario...).
export async function agregarCierre(d: FormData) {
  const supabase = await comerciante();
  const comercio = Number(texto(d, "comercio_id"));
  const desde = texto(d, "desde");
  const hasta = texto(d, "hasta") || desde;
  const fecha = /^\d{4}-\d{2}-\d{2}$/;
  if (!fecha.test(desde) || !fecha.test(hasta) || hasta < desde) {
    await irConError("configuracion", "Revisá las fechas del cierre: la fecha final no puede ser anterior a la inicial.");
  }
  const { error } = await supabase
    .from("cierres")
    .insert({ comercio_id: comercio, desde, hasta, motivo: opcional(d, "motivo")?.slice(0, 80) ?? null });
  if (error) await irConError("configuracion", "No pudimos guardar el cierre. Probá de nuevo.");
  await listo("configuracion");
}

export async function borrarCierre(d: FormData) {
  const supabase = await comerciante();
  await supabase.from("cierres").delete().eq("id", Number(texto(d, "id")));
  await listo("configuracion");
}

// Guarda la foto recién subida a Storage y borra la anterior, si era nuestra.
// Al subir muchas juntas se refresca el panel solo con la última.
export async function guardarFoto(productoId: number, url: string, refrescar = true) {
  const supabase = await comerciante();
  const { data: p } = await supabase.from("productos").select("comercio_id, foto_url").eq("id", productoId).single();
  if (!p) throw new Error("Producto no encontrado");
  const carpeta = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/${p.comercio_id}/`;
  if (!url.startsWith(carpeta)) throw new Error("La foto no es de este comercio");

  const { error } = await supabase.from("productos").update({ foto_url: url }).eq("id", productoId);
  if (error) throw new Error("No se pudo guardar la foto");
  const raiz = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/`;
  if (p.foto_url?.startsWith(raiz)) await supabase.storage.from("productos").remove([p.foto_url.slice(raiz.length)]);
  if (refrescar) refresh();
}

// Refresca el panel después de subir varias fotos.
export async function refrescarPanel() {
  await comerciante();
  refresh();
}

export type ResultadoImportacion = { error?: string; agregados?: number; actualizados?: number; proveedoresNuevos?: string[]; conProveedor?: number; conCosto?: number };

// Carga masiva desde la planilla (ya interpretada en el navegador con
// lib/importar.ts). Agrega los productos nuevos y actualiza los que ya
// estaban (por código o, si no hay código, por nombre). No borra ni oculta
// los que no vienen en la planilla.
export async function importarProductos(comercioId: number, filas: FilaProducto[]): Promise<ResultadoImportacion> {
  const supabase = await comerciante();
  if (!Array.isArray(filas) || !filas.length) return { error: "La planilla no tiene productos." };
  if (filas.length > MAX_FILAS) return { error: `Son más de ${MAX_FILAS} productos: dividí la planilla en dos.` };

  // No confiamos en lo que manda el navegador: se limpia de nuevo cada dato.
  const MODOS = ["exacto", "semaforo", "consultar", "pedido"];
  const SEMAFOROS = ["hay", "poco", "no"];
  // "Se vende por" solo se toma si el comercio usa la venta por peso (Mi gestión).
  const { data: gestion } = await supabase.from("gestion_comercio").select("funciones").eq("comercio_id", comercioId).maybeSingle();
  const conPeso = usaFuncion(gestion?.funciones ?? null, "peso");
  const corto = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
  const limpias = filas
    .map((f) => ({
      fila: Number(f.fila) || 0,
      codigo: corto(f.codigo, 60),
      nombre: corto(f.nombre, 200) ?? "",
      marca: corto(f.marca, 80),
      medida: corto(f.medida, 60),
      material: corto(f.material, 60),
      color: corto(f.color, 40),
      grupo: corto(f.grupo, 120),
      descripcion: corto(f.descripcion, 1000),
      proveedor: corto(f.proveedor, 80),
      unidad: conPeso && f.unidad ? unidadDe(f.unidad) : undefined,
      precio: f.precio === undefined ? undefined : typeof f.precio === "number" && f.precio >= 0 && f.precio < 1e9 ? f.precio : null,
      modo: MODOS.includes(f.modo as string) ? (f.modo as Enum<"modo_stock">) : undefined,
      stock: typeof f.stock === "number" && f.stock >= 0 && f.stock < 1e6 ? redondear3(f.stock) : null,
      semaforo: SEMAFOROS.includes(f.semaforo as string) ? (f.semaforo as Enum<"semaforo">) : null,
      costo: typeof f.costo === "number" && f.costo >= 0 && f.costo < 1e9 ? Math.round(f.costo * 100) / 100 : null,
      minimo: typeof f.minimo === "number" && f.minimo >= 0 && f.minimo <= 99999 ? redondear3(f.minimo) : f.minimo === null ? null : undefined,
    }))
    .filter((f) => f.nombre);

  // Solo trae productos si el comercio es suyo (RLS); si no, el alta falla abajo.
  // Si falla alguna parte no se sigue: con la lista incompleta se repetirían productos.
  let errorLeer = false;
  const { data: existentes } = await paginado(async (d, h) => {
    const r = await supabase.from("productos").select("id, codigo, nombre, unidad").eq("comercio_id", comercioId).order("id").range(d, h);
    if (r.error) errorLeer = true;
    return r;
  });
  if (errorLeer) return { error: "No pudimos leer tus productos. Probá de nuevo." };

  // Los decimales valen solo en lo que va por peso; lo de unidad queda entero.
  const entero = (n: number, unidad: string) => (vaSuelto(unidad) ? n : Math.floor(n));
  const stockDe = (f: (typeof limpias)[number], unidad: string) =>
    f.modo === undefined
      ? {}
      : { modo: f.modo, stock: f.modo === "exacto" ? entero(f.stock ?? 0, unidad) : null, semaforo: f.modo === "semaforo" ? (f.semaforo ?? "hay") : null };

  // Proveedores: se usan los que ya están (mismo nombre, sin importar
  // mayúsculas ni acentos) y se suman los que faltan, con solo el nombre.
  const proveedorDe = new Map<string, number>();
  const proveedoresNuevos: string[] = [];
  const nombresProv = new Map<string, string>();
  for (const f of limpias) if (f.proveedor && !nombresProv.has(nombreNormal(f.proveedor))) nombresProv.set(nombreNormal(f.proveedor), f.proveedor);
  if (nombresProv.size) {
    const { data: provs, error: errorProv } = await supabase.from("proveedores").select("id, nombre").eq("comercio_id", comercioId);
    if (errorProv) return { error: "No pudimos leer tus proveedores. Probá de nuevo." };
    for (const p of provs ?? []) if (!proveedorDe.has(nombreNormal(p.nombre))) proveedorDe.set(nombreNormal(p.nombre), p.id);
    const faltan = [...nombresProv].filter(([clave]) => !proveedorDe.has(clave)).slice(0, 200);
    if (faltan.length) {
      const { data: creados, error } = await supabase
        .from("proveedores")
        .insert(faltan.map(([, nombre]) => ({ comercio_id: comercioId, nombre })))
        .select("id, nombre");
      if (error) return { error: "No pudimos sumar los proveedores de la planilla. Probá de nuevo." };
      for (const p of creados ?? []) {
        proveedorDe.set(nombreNormal(p.nombre), p.id);
        proveedoresNuevos.push(p.nombre);
      }
    }
  }
  const provDe = (f: (typeof limpias)[number]) => (f.proveedor ? proveedorDe.get(nombreNormal(f.proveedor)) : undefined);
  let conProveedor = 0;

  const nuevos: TablesInsert<"productos">[] = [];
  const cambios: { id: number; datos: TablesUpdate<"productos"> }[] = [];
  for (const { fila: f, existente } of emparejar(limpias, existentes ?? [])) {
    if (provDe(f)) conProveedor++;
    if (existente) {
      cambios.push({
        id: existente.id,
        datos: {
          nombre: f.nombre,
          activo: true,
          ...(f.codigo ? { codigo: f.codigo } : {}),
          ...(f.marca ? { marca: f.marca } : {}),
          ...(f.medida ? { medida: f.medida } : {}),
          ...(f.material ? { material: f.material } : {}),
          ...(f.color ? { color: f.color } : {}),
          ...(f.minimo !== undefined && f.minimo !== null ? { stock_minimo: ajustar(f.minimo, f.unidad ?? existente.unidad) } : {}),
          ...(f.grupo ? { grupo: f.grupo } : {}),
          ...(f.descripcion ? { descripcion: f.descripcion } : {}),
          // Si la planilla no trae proveedor, queda el que tenía.
          ...(provDe(f) ? { proveedor_id: provDe(f) } : {}),
          ...(f.precio !== undefined ? { precio: f.precio } : {}),
          ...(f.unidad ? { unidad: f.unidad } : {}),
          ...stockDe(f, f.unidad ?? existente.unidad),
        },
      });
    } else {
      nuevos.push({
        comercio_id: comercioId,
        codigo: f.codigo,
        nombre: f.nombre,
        marca: f.marca,
        medida: f.medida,
        material: f.material,
        color: f.color,
        stock_minimo: f.minimo == null ? null : ajustar(f.minimo, f.unidad),
        unidad: f.unidad ?? "unidad",
        grupo: f.grupo,
        descripcion: f.descripcion,
        proveedor_id: provDe(f) ?? null,
        precio: f.precio ?? null,
        modo: "consultar",
        stock: null,
        semaforo: null,
        ...stockDe(f, f.unidad ?? "unidad"),
      });
    }
  }

  // Precio de costo de cada fila, para guardarlo después como precio de compra.
  const costoDe = new Map<string, number>();
  for (const f of limpias) if (f.costo != null) costoDe.set(f.codigo ? `c:${f.codigo}` : `n:${nombreNormal(f.nombre)}`, f.costo);
  const claveDe = (p: { codigo: string | null; nombre: string }) => (p.codigo && costoDe.has(`c:${p.codigo}`) ? `c:${p.codigo}` : `n:${nombreNormal(p.nombre)}`);

  let creados: { id: number; codigo: string | null; nombre: string }[] = [];
  if (nuevos.length) {
    const { data, error } = await supabase.from("productos").insert(nuevos).select("id, codigo, nombre");
    if (error) return { error: "No pudimos agregar los productos nuevos. Revisá que no haya códigos repetidos y probá de nuevo." };
    creados = data ?? [];
  }
  let actualizados = 0;
  let errorCambios: string | undefined;
  for (let i = 0; i < cambios.length; i += 25) {
    const tanda = await Promise.all(cambios.slice(i, i + 25).map((c) => supabase.from("productos").update(c.datos).eq("id", c.id)));
    actualizados += tanda.filter((r) => !r.error).length;
    const e = tanda.find((r) => r.error)?.error;
    if (e) {
      errorCambios ??= errorProducto(e);
      // Si pide código, ninguno va a pasar: se corta y se pide.
      if (mensajeCodigo(e.message)) return { error: errorProducto(e), agregados: nuevos.length, actualizados };
    }
  }
  // Precios de compra (costo) de la planilla.
  let conCosto = 0;
  if (costoDe.size) {
    const filasCosto = [
      ...creados.map((p) => ({ id: p.id, clave: claveDe(p) })),
      ...cambios.map((c) => {
        const e = (existentes ?? []).find((x) => x.id === c.id)!;
        return { id: c.id, clave: claveDe({ codigo: (c.datos.codigo as string | undefined) ?? e.codigo, nombre: (c.datos.nombre as string | undefined) ?? e.nombre }) };
      }),
    ]
      .filter((x) => costoDe.has(x.clave))
      .map((x) => ({ producto_id: x.id, comercio_id: comercioId, precio: costoDe.get(x.clave)!, actualizado_en: new Date().toISOString() }));
    for (let i = 0; i < filasCosto.length; i += 500) {
      const { error } = await supabase.from("precios_compra").upsert(filasCosto.slice(i, i + 500), { onConflict: "producto_id" });
      if (error) {
        refresh();
        return { error: errorProducto(error), agregados: nuevos.length, actualizados };
      }
      conCosto += Math.min(500, filasCosto.length - i);
    }
  }
  refresh();
  return { agregados: nuevos.length, actualizados, proveedoresNuevos, conProveedor, conCosto, ...(errorCambios && !actualizados && cambios.length ? { error: errorCambios } : {}) };
}

// Responder (o cambiar, o borrar con texto vacío) la respuesta a una reseña.
export async function responderResena(d: FormData) {
  const supabase = await comerciante();
  const resena = Number(texto(d, "resena"));
  if (!resena) return;
  const { error } = await supabase.rpc("responder_resena", { p_resena: resena, p_texto: texto(d, "respuesta").slice(0, 1000) });
  if (error) await irConError("resenas", error.code === "P0001" ? error.message : "No pudimos guardar la respuesta. Probá de nuevo.");
  await listo("resenas");
}

export async function responderPregunta(d: FormData) {
  const supabase = await comerciante();
  const pregunta = Number(texto(d, "pregunta"));
  if (!pregunta) return;
  const { error } = await supabase.rpc("responder_pregunta", { p_pregunta: pregunta, p_texto: texto(d, "respuesta").slice(0, 1000) });
  if (error) await irConError("preguntas", error.code === "P0001" ? error.message : "No pudimos guardar la respuesta. Probá de nuevo.");
  await listo("preguntas");
}

// Borra una pregunta ofensiva o que no corresponde.
export async function borrarPreguntaComercio(d: FormData) {
  const supabase = await comerciante();
  const pregunta = Number(texto(d, "pregunta"));
  if (!pregunta) return;
  await supabase.from("preguntas").delete().eq("id", pregunta);
  await listo("preguntas");
}

// Fotos extra de un producto (galería). Solo se aceptan fotos del propio comercio.
export async function agregarFotoExtra(productoId: number, url: string) {
  const supabase = await comerciante();
  const { data: p } = await supabase.from("productos").select("comercio_id, fotos").eq("id", productoId).single();
  if (!p) throw new Error("Producto no encontrado");
  const carpeta = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/${p.comercio_id}/`;
  if (!url.startsWith(carpeta)) throw new Error("La foto no es de este comercio");
  if ((p.fotos ?? []).length >= 5) throw new Error("Ya tiene 5 fotos extra");
  const { error } = await supabase.from("productos").update({ fotos: [...(p.fotos ?? []), url] }).eq("id", productoId);
  if (error) throw new Error("No se pudo guardar la foto");
  refresh();
}

export async function quitarFotoExtra(productoId: number, url: string) {
  const supabase = await comerciante();
  const { data: p } = await supabase.from("productos").select("fotos").eq("id", productoId).single();
  if (!p || !(p.fotos ?? []).includes(url)) return;
  const { error } = await supabase.from("productos").update({ fotos: p.fotos.filter((f) => f !== url) }).eq("id", productoId);
  if (error) throw new Error("No se pudo quitar la foto");
  const raiz = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/`;
  if (url.startsWith(raiz)) await supabase.storage.from("productos").remove([url.slice(raiz.length)]);
  refresh();
}

// Las frases propias para responder en las reservas. Quién puede, lo decide la base.
export async function guardarFrases(comercio: number, frases: string[]): Promise<{ error?: string; frases?: string[] }> {
  const supabase = await comerciante();
  if (!Number.isInteger(comercio) || !Array.isArray(frases)) return { error: "No pudimos guardar las frases." };
  const limpias = limpiarFrases(frases);
  const { error } = await supabase.from("frases_comercio").upsert({ comercio_id: comercio, frases: limpias, actualizado_en: new Date().toISOString() });
  if (error) {
    console.error("[frases]", error);
    return { error: "No pudimos guardar las frases. Probá de nuevo." };
  }
  refresh();
  return { frases: limpias };
}

// --- Ofertas ---

export type EstadoOferta = { error?: string; ok?: number; programada?: boolean };

export async function crearOferta(_: EstadoOferta, d: FormData): Promise<EstadoOferta> {
  const supabase = await comerciante();
  const comercioId = Number(texto(d, "comercio"));
  const hasta = texto(d, "hasta");
  if (!comercioId) return { error: "Comercio no encontrado." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hasta)) return { error: "Elegí hasta qué día vale la oferta." };
  const inicio = texto(d, "desde");
  if (inicio && !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) return { error: "Elegí qué día empieza la oferta." };
  const desde = inicio > fechaAR(new Date()) ? inicio : null; // null: empieza ya
  if (desde && desde > hasta) return { error: "La oferta tiene que terminar el día que empieza o después." };
  let fila: TablesInsert<"ofertas">;
  if (texto(d, "tipo") === "aviso") {
    const titulo = texto(d, "titulo").slice(0, 80);
    if (titulo.length < 3) return { error: "Escribí un título para la oferta." };
    const imagen = texto(d, "imagen");
    const carpeta = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/productos/${comercioId}/`;
    if (imagen && !imagen.startsWith(carpeta)) return { error: "Esa imagen no es de tu comercio." };
    const promo = leerPromo(d);
    if ("error" in promo) return { error: promo.error };
    fila = { comercio_id: comercioId, titulo, imagen_url: imagen || null, desde, hasta, ...promo };
  } else {
    const producto = Number(texto(d, "producto"));
    const precio = Number(texto(d, "precio"));
    if (!producto) return { error: "Elegí el producto en oferta." };
    if (!Number.isFinite(precio) || precio <= 0) return { error: "Poné el precio de oferta." };
    fila = { comercio_id: comercioId, producto_id: producto, precio_oferta: Math.round(precio * 100) / 100, desde, hasta };
  }
  const { data: nueva, error } = await supabase.from("ofertas").insert(fila).select("id").single();
  if (error) return { error: error.code === "P0001" ? error.message : "No pudimos publicar la oferta. Probá de nuevo." };
  // Oferta libre: los productos que eligió (la base revisa que sean suyos).
  if (!fila.producto_id) {
    const ids = [...new Set(d.getAll("productos").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 20);
    if (ids.length) {
      const { error: e2 } = await supabase.from("oferta_productos").insert(ids.map((producto_id) => ({ oferta_id: nueva.id, producto_id })));
      if (e2) return { error: "La oferta se publicó, pero no pudimos guardar sus productos. Probá elegirlos de nuevo desde la lista." };
    }
  }
  refresh();
  return { ok: Date.now(), programada: !!desde };
}

// Cambia los productos de una oferta libre (se reemplazan por los elegidos).
export async function productosDeOferta(d: FormData) {
  const supabase = await comerciante();
  const id = Number(texto(d, "oferta"));
  if (!id) return;
  const ids = [...new Set(d.getAll("productos").map(Number).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 20);
  const promo = leerPromo(d);
  if ("error" in promo) await irConError("ofertas", promo.error);
  const { error: errorPromo } = await supabase.from("ofertas").update(promo).eq("id", id);
  if (errorPromo) await irConError("ofertas", "No pudimos guardar la promo.");
  await supabase.from("oferta_productos").delete().eq("oferta_id", id);
  if (ids.length) {
    const { error } = await supabase.from("oferta_productos").insert(ids.map((producto_id) => ({ oferta_id: id, producto_id })));
    if (error) await irConError("ofertas", "No pudimos guardar los productos de la oferta.");
  }
  await listo("ofertas");
}

// Tipo de promo con sus números (ver campos-promo.tsx).
function leerPromo(d: FormData): { promo: "nxm" | "segunda" | "porcentaje" | null; lleva: number | null; paga: number | null; porcentaje: number | null } | { error: string } {
  const tipo = texto(d, "promo");
  const n = (k: string) => Math.round(Number(texto(d, k)));
  if (tipo === "nxm") {
    const lleva = n("lleva");
    const paga = n("paga");
    if (!(lleva >= 2 && lleva <= 10 && paga >= 1 && paga < lleva)) return { error: "En \"Llevá X, pagá Y\", Y tiene que ser menor que X (por ejemplo, llevá 4, pagá 3)." };
    return { promo: "nxm", lleva, paga, porcentaje: null };
  }
  if (tipo === "segunda" || tipo === "porcentaje") {
    const porcentaje = n("porcentaje");
    if (!(porcentaje >= 1 && porcentaje <= 90)) return { error: "El porcentaje de descuento va de 1 a 90." };
    return { promo: tipo, lleva: null, paga: null, porcentaje };
  }
  return { promo: null, lleva: null, paga: null, porcentaje: null };
}

export async function borrarOferta(d: FormData) {
  const supabase = await comerciante();
  const id = Number(texto(d, "oferta"));
  if (!id) return;
  await supabase.from("ofertas").delete().eq("id", id);
  await listo("ofertas");
}

// --- Dar de baja el comercio (la cuenta sigue, como comprador) ---

export async function darDeBajaComercio(d: FormData) {
  const supabase = await comerciante();
  const volver = (m: string) => irConError("configuracion", m);
  if (texto(d, "confirmo") !== "si") await volver("Tildá la casilla para confirmar la baja.");
  // Motivo: una opción de la lista, o "Otro" con al menos 30 letras.
  const elegido = texto(d, "motivo");
  const motivo = elegido === "Otro" ? texto(d, "otro") : elegido;
  if (!motivo) await volver("Elegí el motivo de la baja.");
  if (elegido === "Otro" && motivo.length < 30) await volver("Contanos el motivo con al menos 30 letras.");
  const comercio = Number(texto(d, "comercio")) || null;
  const { error } = await supabase.rpc("dar_de_baja_mi_comercio", { p_motivo: motivo, p_comercio: comercio });
  if (error) await irConError("configuracion", error.code === "P0001" ? error.message : "No pudimos dar de baja el comercio. Probá de nuevo.");
  // Si le queda otra sucursal abierta, sigue en el panel con esa.
  const { count } = await supabase.from("comercios").select("id", { count: "exact", head: true }).eq("dueno_id", (await usuarioActual())!.id).is("dado_de_baja_en", null);
  // El local elegido ya no está: se olvida, así el panel se rearma con el que queda.
  (await cookies()).delete(COOKIE_LOCAL);
  redirect(count ? "/panel" : "/cuenta?comercio=baja");
}

// ---------------------------------------------------------------------
// Venta de mostrador (supabase/30_stock_historial_y_mostrador.sql)
// ---------------------------------------------------------------------
export type MedioPago = "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro" | "fiado";
export type ItemVenta = { producto?: number; nombre?: string; cantidad: number; precio: number | null };

// Registra una venta del local: baja el mismo stock que usan las reservas.
// Si es fiada, se anota en la cuenta del cliente (supabase/32_gestion_completa.sql).
// El pedido para llevar o con envío que se está cobrando (supabase/65_pedidos_y_envios.sql).
export type CobroDeEncargo = { id: number; entregado: boolean };

export async function registrarVenta(
  comercioId: number,
  items: ItemVenta[],
  medio: MedioPago,
  cliente?: number | null, // obligatorio si es fiado: va a la cuenta del cliente
  absorbido = 0, // lo que el comercio no cobró porque no tenía cambio
  cobro?: number | null, // cobro de Mercado Pago ya pagado que se registra como esta venta
  lista?: number | null, // lista de precios con la que se cobró (supabase/54_listas_de_precios.sql)
  encargo?: CobroDeEncargo | null,
  presupuesto?: number | null, // el que aceptó el cliente (supabase/69_presupuestos_y_horario_del_equipo.sql)
  segundo?: { medio: MedioPago; monto: number } | null, // la parte que pagó con otro medio (supabase/79_dos_medios_y_aviso_reserva.sql)
): Promise<{ numero?: number; total?: number; faltantes?: number; error?: string }> {
  const supabase = await comerciante();
  if (!items.length) return { error: "Agregá al menos un producto." };
  // Un cobro de Mercado Pago se registra una sola vez: se "toma" antes (si
  // quedó tomado más de 2 minutos, es que se cortó en el medio y se puede retomar).
  const db = cobro ? supabaseAdmin() : null;
  if (cobro) {
    if (!db) return { error: "No se pudo registrar el cobro de Mercado Pago." };
    const { data: tomado } = await db
      .from("mp_cobros")
      .update({ tomado_en: new Date().toISOString() })
      .eq("id", cobro)
      .eq("comercio_id", comercioId)
      .eq("estado", "pagado")
      .is("venta_id", null)
      .or(`tomado_en.is.null,tomado_en.lt.${new Date(Date.now() - 120_000).toISOString()}`)
      .select("id");
    if (!tomado?.length) return { error: "Ese cobro de Mercado Pago ya quedó registrado como venta." };
  }
  const limpios = items.map((i) => ({
    ...(i.producto ? { producto: i.producto } : { nombre: (i.nombre ?? "").slice(0, 200) || "Varios" }),
    cantidad: limpiarCantidad(i.cantidad, 9999),
    precio: i.precio == null || !Number.isFinite(i.precio) ? null : Math.max(0, i.precio),
  }));
  const comun = {
    p_items: limpios,
    p_medio: medio,
    p_cliente: cliente ?? null,
    p_absorbido: Number.isFinite(absorbido) && absorbido > 0 ? Math.round(absorbido * 100) / 100 : 0,
    p_lista: lista && Number.isInteger(lista) ? lista : null,
    ...(segundo ? { p_medio2: segundo.medio, p_monto2: segundo.monto } : {}),
  };
  const { data, error } = encargo
    ? await supabase.rpc("cobrar_encargo", { p_encargo: encargo.id, p_entregado: encargo.entregado, ...comun })
    : await supabase.rpc("registrar_venta", { p_comercio: comercioId, ...comun });
  if (cobro && db) await db.from("mp_cobros").update(error ? { tomado_en: null } : { venta_id: data?.[0]?.venta_id ?? null }).eq("id", cobro);
  if (error) return { error: explicarError(error, "la venta") };
  const r = data?.[0];
  // La venta ya está: si esto falla, el presupuesto solo queda como vigente.
  if (presupuesto && r) {
    const { error: sinAnotar } = await supabase.rpc("presupuesto_vendido", { p_id: presupuesto, p_venta: r.venta_id });
    if (sinAnotar) console.error("[presupuestos: vendido]", sinAnotar.code, sinAnotar.message);
  }
  refresh();
  return { numero: r?.numero, total: r?.total, faltantes: r?.faltantes };
}

// Para las ventas que se mandaron sin internet y se cortó en el medio: ¿llegó
// igual? Busca una venta del comercio con el mismo total, medio de pago,
// cliente y productos, registrada poco después de que se cobró.
export async function ventaYaRegistrada(comercioId: number, p: { total: number; medio: MedioPago; cliente: number | null; items: ItemVenta[]; creada: string }): Promise<boolean | null> {
  const supabase = await comerciante();
  const desde = new Date(new Date(p.creada).getTime() - 60_000).toISOString();
  const hasta = new Date(new Date(p.creada).getTime() + 10 * 60_000).toISOString();
  let consulta = supabase.from("ventas").select("id, venta_items(producto_id, nombre, cantidad)").eq("comercio_id", comercioId).eq("medio_pago", p.medio).eq("total", p.total).is("anulada_en", null).gte("creada_en", desde).lte("creada_en", hasta);
  consulta = p.cliente ? consulta.eq("cliente_id", p.cliente) : consulta.is("cliente_id", null);
  const { data, error } = await consulta.limit(20);
  if (error) return null;
  const firma = (xs: { producto?: number | null; nombre?: string | null; cantidad: number }[]) =>
    xs
      .map((x) => `${x.producto ?? x.nombre ?? ""}x${redondear3(x.cantidad)}`)
      .sort()
      .join("|");
  const buscada = firma(p.items.map((i) => ({ producto: i.producto ?? null, nombre: i.producto ? null : (i.nombre ?? "").slice(0, 200) || "Varios", cantidad: i.cantidad })));
  return (data ?? []).some((v) => firma(v.venta_items.map((i) => ({ producto: i.producto_id, nombre: i.producto_id ? null : i.nombre, cantidad: Number(i.cantidad) }))) === buscada);
}

// Anula una venta (queda registrada como anulada) y devuelve el stock. Si se
// cobró con el QR de Mercado Pago, también devuelve la plata ("mp") o anota que
// se la dan por otro lado ("aparte"). Primero se anula: la base controla el permiso.
export async function anularVenta(ventaId: number, plata: "mp" | "aparte" = "aparte"): Promise<{ error?: string; devuelta?: boolean }> {
  const supabase = await comerciante();
  const { error } = await supabase.rpc("anular_venta", { p_venta: ventaId });
  if (error) return { error: explicarError(error, "la anulación") };
  const db = supabaseAdmin();
  const { data: cobro } = db ? await db.from("mp_cobros").select("id").eq("venta_id", ventaId).eq("estado", "pagado").maybeSingle() : { data: null };
  let devuelta: boolean | undefined;
  if (cobro) {
    if (plata === "mp") devuelta = await devolverCobro(cobro.id);
    else await anotarDevueltaAparte(cobro.id);
  }
  refresh();
  return { devuelta };
}
