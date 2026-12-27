// Secciones del panel del comercio, agrupadas como en el prototipo de
// gestión (Vender, Mercadería, Números, Cuenta). Lo usan el menú (cliente) y
// las páginas (servidor), así que acá no hay nada que dependa del servidor.

// Qué puede hacer cada persona dentro del comercio.
export type Permiso =
  | "vender" // mostrador y atender reservas
  | "productos" // cargar y cambiar productos y stock
  | "numeros" // ventas en plata, estadísticas, caja y costos
  | "comercio" // datos del comercio, horarios, días cerrados
  | "equipo" // dar o quitar accesos
  | "plan"; // plan y pago (siempre solo del dueño)

// Qué incluye cada plan.
export type Funcion = "web" | "stock" | "gestion" | "reportes" | "equipo";
export type Plan = "comun" | "pro";
export const PLANES: Record<Plan, { nombre: string; precio: number; funciones: Funcion[]; resumen: string }> = {
  comun: { nombre: "Plan común", precio: 30000, funciones: ["web", "stock"], resumen: "Vender en VeciRed y en el mostrador, con el stock al día." },
  pro: {
    nombre: "Plan Pro",
    precio: 50000,
    funciones: ["web", "stock", "gestion", "reportes", "equipo"],
    resumen: "Todo: además, compras, proveedores, reportes, caja y equipo.",
  },
};

export type Icono = "inicio" | "reservas" | "mostrador" | "preguntas" | "resenas" | "caja" | "historial" | "ofertas" | "camion" | "grafico" | "ajustes" | "gente" | "estrella" | "tilde" | "fiado" | "alerta" | "plata" | "calendario" | "candado";

export type Seccion = {
  id: string;
  nombre: string;
  corto?: string; // para el menú del celular
  icono: Icono;
  grupo: "Vender" | "Mercadería" | "Números" | "Cuenta";
  href: string;
  permiso?: Permiso;
  funcion?: Funcion;
  // Se entra desde otra sección (sus partes se eligen ahí adentro) y no va en el menú.
  dentroDe?: string;
  // "nuevo": ya está en el panel nuevo · "actual": abre el panel de siempre
  // (todavía no se mudó) · "pronto": se está armando.
  estado: "nuevo" | "actual" | "pronto";
};

export const SECCIONES: Seccion[] = [
  { id: "resumen", nombre: "Resumen", icono: "inicio", grupo: "Vender", href: "/panel", estado: "nuevo" },
  { id: "reservas", nombre: "Reservas", icono: "reservas", grupo: "Vender", href: "/panel/reservas", permiso: "vender", estado: "nuevo" },
  { id: "mostrador", nombre: "Venta de mostrador", corto: "Mostrador", icono: "mostrador", grupo: "Vender", href: "/panel/mostrador", permiso: "vender", funcion: "stock", estado: "nuevo" },
  { id: "encargos", nombre: "Pedidos y envíos", corto: "Pedidos", icono: "camion", grupo: "Vender", href: "/panel/pedidos", permiso: "vender", funcion: "gestion", estado: "nuevo" },
  { id: "presupuestos", nombre: "Presupuestos", icono: "reservas", grupo: "Vender", href: "/panel/presupuestos", permiso: "vender", funcion: "gestion", estado: "nuevo" },
  { id: "tareas", nombre: "Tareas del día", corto: "Tareas", icono: "tilde", grupo: "Vender", href: "/panel/tareas", permiso: "vender", estado: "nuevo" },
  { id: "clientes", nombre: "Clientes y cuenta corriente", corto: "Clientes", icono: "fiado", grupo: "Vender", href: "/panel/clientes", permiso: "vender", funcion: "gestion", estado: "nuevo" },
  { id: "preguntas", nombre: "Preguntas", icono: "preguntas", grupo: "Vender", href: "/panel/preguntas", permiso: "vender", estado: "nuevo" },
  { id: "resenas", nombre: "Reseñas", icono: "resenas", grupo: "Vender", href: "/panel/resenas", permiso: "vender", estado: "nuevo" },
  { id: "productos", nombre: "Productos y stock", corto: "Productos", icono: "caja", grupo: "Mercadería", href: "/panel/productos", permiso: "productos", estado: "nuevo" },
  { id: "historial", nombre: "Historial de stock", corto: "Historial", icono: "historial", grupo: "Mercadería", href: "/panel/historial", dentroDe: "productos", permiso: "productos", funcion: "stock", estado: "nuevo" },
  { id: "conteo", nombre: "Contar stock", corto: "Contar", icono: "tilde", grupo: "Mercadería", href: "/panel/conteo", dentroDe: "productos", permiso: "productos", funcion: "stock", estado: "nuevo" },
  { id: "perdidas", nombre: "Roturas y pérdidas", corto: "Pérdidas", icono: "alerta", grupo: "Mercadería", href: "/panel/perdidas", dentroDe: "productos", permiso: "productos", funcion: "stock", estado: "nuevo" },
  { id: "recetas", nombre: "Recetas", icono: "caja", grupo: "Mercadería", href: "/panel/recetas", permiso: "productos", funcion: "gestion", estado: "nuevo" },
  { id: "pases", nombre: "Pases entre sucursales", corto: "Pases", icono: "camion", grupo: "Mercadería", href: "/panel/pases", permiso: "vender", funcion: "gestion", estado: "nuevo" },
  { id: "listas", nombre: "Listas de precios", corto: "Listas", icono: "plata", grupo: "Mercadería", href: "/panel/listas", permiso: "productos", funcion: "gestion", estado: "nuevo" },
  { id: "promos", nombre: "Promos del mostrador", corto: "Promos", icono: "ofertas", grupo: "Mercadería", href: "/panel/promos", dentroDe: "ofertas", permiso: "productos", funcion: "gestion", estado: "nuevo" },
  { id: "ofertas", nombre: "Ofertas", icono: "ofertas", grupo: "Mercadería", href: "/panel/ofertas", permiso: "productos", estado: "nuevo" },
  { id: "reponer", nombre: "Qué reponer", corto: "Reponer", icono: "alerta", grupo: "Mercadería", href: "/panel/reponer", permiso: "productos", funcion: "stock", estado: "nuevo" },
  { id: "vencimientos", nombre: "Vencimientos", icono: "calendario", grupo: "Mercadería", href: "/panel/vencimientos", permiso: "productos", funcion: "stock", estado: "nuevo" },
  { id: "compras", nombre: "Compras y proveedores", corto: "Compras", icono: "camion", grupo: "Mercadería", href: "/panel/compras", permiso: "productos", funcion: "gestion", estado: "nuevo" },
  { id: "deudas", nombre: "Cuánto les debo a mis proveedores", corto: "Deudas", icono: "plata", grupo: "Mercadería", href: "/panel/compras/deudas", dentroDe: "compras", permiso: "productos", funcion: "gestion", estado: "nuevo" },
  { id: "estadisticas", nombre: "Estadísticas", icono: "grafico", grupo: "Números", href: "/panel/estadisticas", permiso: "numeros", estado: "nuevo" },
  { id: "ganancia", nombre: "Ganancia por producto", corto: "Ganancia", icono: "grafico", grupo: "Números", href: "/panel/ganancia", permiso: "numeros", funcion: "stock", estado: "nuevo" },
  { id: "ganancia_mes", nombre: "Cuánto gané este mes", corto: "Ganancia del mes", icono: "plata", grupo: "Números", href: "/panel/ganancia/mes", dentroDe: "ganancia", permiso: "numeros", funcion: "reportes", estado: "nuevo" },
  { id: "caja", nombre: "Ventas y caja", corto: "Caja", icono: "plata", grupo: "Números", href: "/panel/caja", permiso: "numeros", funcion: "reportes", estado: "nuevo" },
  { id: "contador", nombre: "Carpeta del contador", corto: "Contador", icono: "historial", grupo: "Números", href: "/panel/contador", dentroDe: "caja", permiso: "numeros", funcion: "reportes", estado: "nuevo" },
  { id: "facturas", nombre: "Facturas de ARCA", corto: "Facturas", icono: "plata", grupo: "Cuenta", href: "/panel/facturas", permiso: "vender", estado: "nuevo" },
  { id: "cobros", nombre: "Cobros con Mercado Pago", corto: "Mercado Pago", icono: "plata", grupo: "Cuenta", href: "/panel/mercadopago", permiso: "vender", estado: "nuevo" },
  { id: "impresora", nombre: "Impresora y cajón", corto: "Impresora", icono: "mostrador", grupo: "Cuenta", href: "/panel/impresora", permiso: "vender", funcion: "stock", estado: "nuevo" },
  { id: "sucursales", nombre: "Sucursales", icono: "inicio", grupo: "Cuenta", href: "/panel/sucursales", permiso: "numeros", funcion: "gestion", estado: "nuevo" },
  { id: "gestion", nombre: "Mi gestión", icono: "tilde", grupo: "Cuenta", href: "/panel/gestion", permiso: "plan", estado: "nuevo" },
  { id: "comercio", nombre: "Mi comercio", icono: "ajustes", grupo: "Cuenta", href: "/panel/comercio", permiso: "comercio", estado: "nuevo" },
  { id: "seguridad", nombre: "Seguridad y registro", corto: "Seguridad", icono: "candado", grupo: "Cuenta", href: "/panel/seguridad", permiso: "plan", estado: "nuevo" },
  { id: "equipo", nombre: "Equipo", icono: "gente", grupo: "Cuenta", href: "/panel/equipo", permiso: "equipo", funcion: "equipo", estado: "nuevo" },
  { id: "plan", nombre: "Plan", icono: "estrella", grupo: "Cuenta", href: "/panel/plan", permiso: "plan", estado: "nuevo" },
  { id: "ayuda", nombre: "Ayuda", icono: "preguntas", grupo: "Cuenta", href: "/panel/ayuda", estado: "nuevo" },
];

// La sección del menú y las que van adentro, en el orden en que se muestran.
const ORDEN_PARTES = ["productos", "conteo", "perdidas", "historial", "promos", "ofertas", "compras", "deudas", "ganancia", "ganancia_mes"];
export function seccionConPartes(id: string) {
  const madre = SECCIONES.find((s) => s.id === id)?.dentroDe ?? id;
  return SECCIONES.filter((s) => s.id === madre || s.dentroDe === madre).sort((a, b) => ORDEN_PARTES.indexOf(a.id) - ORDEN_PARTES.indexOf(b.id));
}

export const GRUPOS = ["Vender", "Mercadería", "Números", "Cuenta"] as const;
