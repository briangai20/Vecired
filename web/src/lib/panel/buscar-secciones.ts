import { buscarCorrigiendo, coincideExacto, normalizar, palabrasBuscadas } from "@/lib/busqueda";
import { SECCIONES } from "./secciones";

// El buscador del menú del panel: con qué otras palabras se busca cada sección,
// y las pantallas que no están en el menú porque se entra desde otra.

const PALABRAS: Record<string, string> = {
  resumen: "inicio principal",
  reservas: "pedidos vecired web retirar aceptar código",
  mostrador: "vender cobrar venta local cambio devolución devolver anular ticket código de barras",
  encargos: "envío delivery para llevar encargos repartidor",
  presupuestos: "cotización",
  tareas: "pendientes lista limpieza",
  clientes: "fiado deuda deben cobrar pagos saldo",
  preguntas: "consultas responder",
  resenas: "opiniones estrellas comentarios responder calificación",
  productos: "mercadería precios agregar cargar importar excel fotos duplicar",
  historial: "movimientos cambios de stock",
  conteo: "inventario recuento",
  perdidas: "roto falta robo merma",
  recetas: "ingredientes insumos elaboración costo",
  pases: "transferir mercadería locales",
  listas: "mayorista precio especial",
  promos: "2x1 combos descuentos",
  ofertas: "descuentos rebajas programadas",
  reponer: "faltantes pedido proveedor stock mínimo comprar",
  vencimientos: "vencidos fecha lotes",
  compras: "proveedor remito costo factura de compra",
  deudas: "deuda debo pagar pagos cuenta corriente cheque vence factura",
  estadisticas: "ventas gráficos números visitas",
  ganancia: "margen costo rentabilidad",
  ganancia_mes: "gastos alquiler sueldos luz impuestos resultado balance mensual perdí",
  caja: "cierre arqueo turno gastos retiros excel planilla efectivo",
  contador: "contadora estudio excel planilla iva impuestos bajar",
  facturas: "afip arca facturar monotributo responsable inscripto iva factura a b c nota de credito",
  cobros: "mercado pago qr tarjeta",
  impresora: "ticket cajón imprimir",
  sucursales: "locales",
  gestion: "sugerencias rubro armar funciones prender apagar activar módulos redondeo balanza",
  comercio: "horarios dirección logo whatsapp instagram feriados vacaciones baja datos",
  seguridad: "código pin contraseña registro autorización",
  equipo: "empleados encargado permisos invitar personas",
  plan: "pago suscripción precio pro",
  ayuda: "soporte cómo se hace dudas problema contacto",
};

// "como": se ve si se puede entrar a esa sección.
const PANTALLAS = [
  { id: "cartel", nombre: "Cartel con QR", como: "comercio", href: "/panel/comercio/cartel", palabras: "imprimir vidriera código" },
  { id: "semana", nombre: "Resumen de la semana", como: "estadisticas", href: "/panel/semana", palabras: "semanal" },
  { id: "etiquetas", nombre: "Etiquetas de precios", como: "productos", href: "/panel/productos/etiquetas", palabras: "imprimir góndola código de barras" },
  { id: "precios", nombre: "Subir precios", como: "productos", href: "/panel/productos/precios", palabras: "cambiar aumentar aumento porcentaje inflación" },
  { id: "lista-precios", nombre: "Lista de precios", como: "productos", href: "/panel/productos/lista", palabras: "mandar whatsapp pdf imprimir catálogo" },
];

type Buscable = { id: string; nombre: string; href: string; disponible: string };
export type Hallada<T> = { clave: string; nombre: string; href: string; dentroDe?: string; seccion: T };

/** Lo que se puede abrir y coincide, primero lo que lo dice en el nombre. */
export function buscarSecciones<T extends Buscable>(secciones: T[], q: string): { lista: Hallada<T>[]; aprox: boolean } {
  const buscadas = palabrasBuscadas(q);
  if (!buscadas.length) return { lista: [], aprox: false };
  const nombreDe = (id?: string) => SECCIONES.find((s) => s.id === id)?.nombre;
  const visibles = secciones.filter((s) => s.disponible !== "sin-permiso" && s.disponible !== "apagada");
  const todas = [
    ...visibles.map((s) => ({ clave: s.id, nombre: s.nombre, href: s.href, dentroDe: nombreDe(SECCIONES.find((x) => x.id === s.id)?.dentroDe), seccion: s, palabras: PALABRAS[s.id] ?? "" })),
    ...PANTALLAS.flatMap((p) => {
      const s = visibles.find((x) => x.id === p.como);
      return s ? [{ clave: p.id, nombre: p.nombre, href: p.href, dentroDe: s.nombre, seccion: s, palabras: p.palabras }] : [];
    }),
  ];
  const { lista, aprox } = buscarCorrigiendo(todas, (x) => `${x.nombre} ${x.palabras}`, q);
  // 0: el nombre empieza así · 1: lo tiene en el nombre · 2: por otra palabra.
  const lugar = (n: string) => (normalizar(n).startsWith(buscadas[0]) && coincideExacto(n, buscadas) ? 0 : coincideExacto(n, buscadas) ? 1 : 2);
  return { lista: lista.map((x) => ({ x, l: lugar(x.nombre) })).sort((a, b) => a.l - b.l).map(({ x }) => ({ clave: x.clave, nombre: x.nombre, href: x.href, dentroDe: x.dentroDe, seccion: x.seccion })), aprox };
}
