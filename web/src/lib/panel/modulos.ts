import { sinAcentos } from "@/lib/rubros";
import { CON_OTRO, RUBROS_GESTION, type RubroGestion } from "./rubros-gestion";
import type { Icono } from "./secciones";

// "Mi gestión": las funciones del panel que cada comercio prende o apaga
// (supabase/58_gestion_por_comercio.sql). El rubro sugiere y el dueño decide.
// Toda función nueva que no le sirva a todos se suma acá, con sus rubros en rubros-gestion.ts.

export type Modulo = {
  id: string;
  nombre: string;
  detalle: string;
  icono: Icono;
  secciones: string[]; // ids de lib/panel/secciones.ts que se muestran o se esconden
  todos?: boolean; // viene sugerida a cualquier rubro (las demás, en rubros-gestion.ts)
  variosLocales?: boolean; // solo tiene sentido con más de un local
  conMP?: boolean; // solo se ofrece si VeciRed ya tiene habilitado Mercado Pago
  // Se sumó después de "Mi gestión" (fecha ISO): quien todavía no eligió no la ve
  // hasta prenderla, y a quien ya había elegido se le avisa que existe.
  desde?: string;
};

export const MODULOS: Modulo[] = [
  { id: "ticket", nombre: "Ticket y cajón", detalle: "Imprimir el ticket al cobrar y abrir el cajón de la plata.", icono: "mostrador", secciones: ["impresora"] },
  { id: "turnos", nombre: "Turnos por cajero", detalle: "Cada cajero abre y cierra contando la plata: si falta, sabés en qué turno fue. Para cobrar hay que abrir un turno.", icono: "gente", secciones: [], desde: "2026-12-23T13:31:00-03:00" },
  { id: "mas_vendidos", nombre: "Lo más vendido en el mostrador", detalle: "Botones con lo que más vendiste en el último mes, para sumarlo de un toque, sin buscarlo ni leer el código.", icono: "mostrador", secciones: [], todos: true },
  { id: "ventas_espera", nombre: "Ventas en espera", detalle: "Si el cliente se olvidó algo, dejás su venta en espera, atendés al siguiente y después la retomás.", icono: "mostrador", secciones: [], todos: true },
  { id: "dos_medios", nombre: "Cobrar con dos medios de pago", detalle: "Una parte en efectivo y el resto por transferencia, por ejemplo. Cada parte queda en su medio en la caja.", icono: "caja", secciones: [], todos: true },
  { id: "cambios", nombre: "Cambiar un producto por otro", detalle: "El cliente trae algo y se lleva otra cosa: se anota en un solo paso y se cobra o se devuelve la diferencia.", icono: "mostrador", secciones: [], todos: true },
  { id: "peso", nombre: "Venta por peso o a granel", detalle: "Productos por kilo, metro o litro: ponés lo que marca la balanza (o cuánta plata quiere llevar) y calcula el precio y el stock.", icono: "caja", secciones: [], desde: "2026-12-23T13:43:00-03:00" },
  { id: "balanza", nombre: "Etiquetas de balanza", detalle: "Si tu balanza imprime etiquetas con código de barras, las leés en el mostrador y el producto entra con su peso o su importe.", icono: "mostrador", secciones: [], desde: "2026-12-23T14:55:00-03:00" },
  { id: "redondeo", nombre: "Redondeo en efectivo", detalle: "Si pagan en efectivo, el total baja solo a un monto fácil de cobrar ($ 2.901,08 pasa a $ 2.900). Siempre a favor del cliente.", icono: "plata", secciones: [], desde: "2026-12-23T14:08:00-03:00" },
  { id: "recetas", nombre: "Recetas e ingredientes", detalle: "Para lo que preparás en el local: al vender un sándwich o anotar una tanda de pan, bajan los ingredientes y sabés cuánto te cuesta.", icono: "caja", secciones: ["recetas"], desde: "2026-12-23T15:30:00-03:00" },
  { id: "encargos", nombre: "Pedidos para llevar y con envío", detalle: "Lo que te piden por teléfono o WhatsApp: a nombre de quién, para qué hora, a dónde va y quién lo lleva. Se cobra al entregar o antes.", icono: "camion", secciones: ["encargos"], desde: "2026-12-23T15:45:00-03:00" },
  { id: "presupuestos", nombre: "Presupuestos", detalle: "Armás el presupuesto en el mostrador y sale con tu logo y tus datos, para mandar por WhatsApp, imprimir o guardar en PDF. Si lo aceptan, lo cobrás con esos precios.", icono: "reservas", secciones: ["presupuestos"], desde: "2026-12-24T12:00:00-03:00" },
  { id: "pago_online", nombre: "Reservas pagadas online", detalle: "El cliente paga con tarjeta de crédito y la plata queda retenida: la cobrás cuando retira y ponés su código. Necesita tu Mercado Pago conectado.", icono: "plata", secciones: [], conMP: true, desde: "2026-12-23T20:00:00-03:00" },
  { id: "promos", nombre: "Promos y combos", detalle: "2x1, combos y descuentos que se aplican solos en el mostrador.", icono: "ofertas", secciones: ["promos"] },
  { id: "listas", nombre: "Listas de precios", detalle: "Precio mayorista o especial para algunos clientes.", icono: "plata", secciones: ["listas"] },
  { id: "clientes", nombre: "Clientes y cuenta corriente", detalle: "Tus clientes, lo que te deben y sus pagos.", icono: "fiado", secciones: ["clientes"], todos: true },
  { id: "compras", nombre: "Compras y qué reponer", detalle: "Proveedores, compras con su costo, pedidos y aviso de lo que se termina.", icono: "camion", secciones: ["compras", "reponer"], todos: true },
  { id: "deudas", nombre: "Cuánto les debo a mis proveedores", detalle: "Lo que compraste a pagar, qué vence y los pagos, enteros o en partes. Se usa junto con Compras y qué reponer.", icono: "plata", secciones: ["deudas"], todos: true },
  { id: "ganancia_mes", nombre: "Cuánto gané este mes", detalle: "Lo que vendiste, menos lo que te costó y los gastos: alquiler, sueldos, luz y los de la caja.", icono: "plata", secciones: ["ganancia_mes"], todos: true },
  { id: "contador", nombre: "Carpeta del contador", detalle: "Lo de cada mes, junto: ventas, compras con sus facturas y gastos. Lo bajás en Excel o le das un enlace a tu contador, que solo puede mirar.", icono: "historial", secciones: ["contador"], todos: true },
  { id: "maximo", nombre: "Stock máximo", detalle: "Un tope por producto en Qué reponer, para no comprar de más. Se usa junto con Compras y qué reponer.", icono: "alerta", secciones: [], desde: "2026-12-23T15:28:00-03:00" },
  { id: "revision", nombre: "Aviso para revisar el stock", detalle: "Te avisa antes de que un producto figure \"Stock sin confirmar\", para decir si sigue igual o cuánto queda.", icono: "tilde", secciones: [], todos: true },
  { id: "espera", nombre: "Avisame cuando haya", detalle: "En lo que tenés agotado, el cliente se anota y le avisamos cuando lo repongas. Vos ves cuántos lo esperan.", icono: "gente", secciones: [], todos: true },
  { id: "baja_precio", nombre: "Avisar cuando bajás un precio", detalle: "Al que guardó un producto tuyo con el corazón le avisamos si baja un 5% o más. Sale una vez por día, a las 10.", icono: "plata", secciones: [], todos: true },
  { id: "responde", nombre: "Mostrar qué tan rápido respondés", detalle: "En tu página, los vecinos ven \"Suele responder en 10 minutos\". Sale solo cuando ya respondiste varias reservas y tardás una hora o menos.", icono: "reservas", secciones: [], todos: true },
  { id: "vencimientos", nombre: "Vencimientos", detalle: "Aviso de lo que está por vencer, para venderlo antes.", icono: "calendario", secciones: ["vencimientos"] },
  { id: "perdidas", nombre: "Roturas y pérdidas", detalle: "Lo que se rompe, falta o se usa en el local, y cuánta plata es.", icono: "alerta", secciones: ["perdidas"] },
  { id: "tareas", nombre: "Tareas del día", detalle: "Una lista para el equipo, con quién hizo cada cosa.", icono: "tilde", secciones: ["tareas"] },
  { id: "pases", nombre: "Pases entre sucursales", detalle: "Pedir, enviar y recibir mercadería entre tus locales.", icono: "camion", secciones: ["pases"], todos: true, variosLocales: true },
];

// Los rubros que coinciden con lo que escribió el comercio ("Almacén y fiambrería" son dos).
export function rubrosDe(texto: string): RubroGestion[] {
  const t = sinAcentos(texto);
  return RUBROS_GESTION.filter((r) => r.claves.some((c) => t.includes(c)));
}

// Las que se le ofrecen a este comercio (sin sucursales, no tiene sentido pasar mercadería).
export const modulosPara = (variosLocales: boolean, conMP = false) => MODULOS.filter((m) => (variosLocales || !m.variosLocales) && (conMP || !m.conMP));

// El panel armado para uno o más rubros (ninguno: el de un rubro que no está en la lista).
export function panelDe(rubros: RubroGestion[], variosLocales: boolean) {
  const con = new Set(rubros.length ? rubros.flatMap((r) => r.con) : CON_OTRO);
  const sobra = (id: string) => rubros.length > 0 && rubros.every((r) => r.sin?.includes(id));
  return modulosPara(variosLocales)
    .filter((m) => con.has(m.id) || (m.todos && !sobra(m.id)))
    .map((m) => m.id);
}

export const sugeridos = (rubro: string, variosLocales: boolean) => panelDe(rubrosDe(rubro), variosLocales);

// ¿El comercio usa esta función? null: todavía no eligió, usa todas las que ya estaban.
export const usaFuncion = (funciones: string[] | null, id: string) => (funciones === null ? !MODULOS.find((m) => m.id === id)?.desde : funciones.includes(id));

// Funciones sugeridas para el rubro que salieron después de la última vez que
// el comercio eligió: se le avisa en el resumen hasta que elija o las descarte.
export function novedades(funciones: string[] | null, elegidoEn: string | null, rubro: string, variosLocales: boolean) {
  if (!funciones || !elegidoEn) return [];
  const ids = sugeridos(rubro, variosLocales);
  return MODULOS.filter((m) => m.desde && ids.includes(m.id) && !funciones.includes(m.id) && new Date(m.desde) > new Date(elegidoEn));
}

// ¿Esta sección del panel está apagada?
export const seccionApagada = (funciones: string[] | null, seccion: string): boolean => {
  // Las deudas salen de las compras: sin compras, tampoco están.
  if (seccion === "deudas" && seccionApagada(funciones, "compras")) return true;
  const m = MODULOS.find((x) => x.secciones.includes(seccion));
  return !!m && !usaFuncion(funciones, m.id);
};
