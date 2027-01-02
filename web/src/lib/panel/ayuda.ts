import { buscarCorrigiendo } from "@/lib/busqueda";

// Centro de ayuda del panel: cómo se hace cada cosa, paso a paso. Los nombres
// entre comillas son los de los botones: si se cambia uno, cambiarlo acá.

export const TEMAS = ["Para empezar", "Vender en el local", "Reservas de VeciRed", "Mercadería y precios", "Caja y números", "Equipo y configuración"] as const;

export type Articulo = {
  id: string;
  tema: (typeof TEMAS)[number];
  p: string;
  pasos: string[];
  nota?: string;
  /** Con qué otras palabras se busca. */
  palabras: string;
  /** Sección del panel (lib/panel/secciones): sin permiso para verla, la pregunta no aparece. */
  seccion: string;
  /** Función de Mi gestión que tiene que estar prendida, si no es la de la sección. */
  modulo?: string;
  /** Pantalla que abre el botón, si no es la de la sección. */
  href?: string;
};

export const ARTICULOS: Articulo[] = [
  {
    id: "cargar-producto",
    tema: "Para empezar",
    p: "¿Cómo cargo un producto?",
    pasos: ["Entrá a Productos y stock.", "Tocá “Agregar un producto a mano”.", "Completá el nombre, el precio y cómo querés mostrar el stock.", "Tocá “Agregar producto”."],
    palabras: "agregar nuevo publicar subir mercadería artículo",
    seccion: "productos",
  },
  {
    id: "excel",
    tema: "Para empezar",
    p: "¿Cómo cargo muchos productos con Excel?",
    pasos: [
      "En Productos y stock, abrí “Cargar o actualizar desde Excel”.",
      "Elegí tu archivo. Puede ser la lista de tu proveedor o la que ya usás.",
      "Revisá qué columna es cada dato: nombre, precio, stock, código.",
      "Mirá cómo quedan y confirmá la carga.",
    ],
    palabras: "planilla importar lista masivo todos juntos archivo proveedor",
    seccion: "productos",
  },
  {
    id: "mostrar-stock",
    tema: "Para empezar",
    p: "¿Tengo que tener el stock exacto?",
    pasos: [
      "No. En cada producto elegís “Cómo mostrás el stock”.",
      "“Cantidad exacta”: ponés las unidades y bajan solas con cada venta y cada reserva.",
      "“Hay / poco / no hay”: lo cambiás vos cuando haga falta.",
      "También podés dejarlo a consultar o sobre pedido.",
    ],
    palabras: "cantidad unidades semáforo a pedido consultar",
    seccion: "productos",
  },
  {
    id: "horario",
    tema: "Para empezar",
    p: "¿Cómo cambio mi horario o aviso que cierro unos días?",
    pasos: [
      "Entrá a Mi comercio.",
      "El horario de cada día está en “Datos del comercio”. Ahí también marcás si abrís los feriados.",
      "Para vacaciones o un día suelto, usá “Días que cerrás” y tocá “Agregar cierre”.",
    ],
    nota: "Mientras figurás cerrado, el tiempo para responder reservas no corre.",
    palabras: "horarios vacaciones feriado cerrado abierto atención",
    seccion: "comercio",
  },
  {
    id: "cartel",
    tema: "Para empezar",
    p: "¿Cómo hago para que mis clientes encuentren mi página?",
    pasos: ["Imprimí el cartel con QR y pegalo en la vidriera o al lado de la caja.", "El cliente apunta con la cámara del celular y entra directo a tu página.", "También podés abrir “Ver mi página”, en el menú, y compartir el enlace."],
    palabras: "qr vidriera compartir difundir enlace instagram",
    seccion: "comercio",
    href: "/panel/comercio/cartel",
  },
  {
    id: "cobrar",
    tema: "Vender en el local",
    p: "¿Cómo cobro una venta?",
    pasos: ["Entrá a Venta de mostrador.", "Tocá los productos, buscalos por nombre o leé el código de barras.", "Elegí cómo pagó.", "Cobrá. El stock baja solo."],
    palabras: "vender mostrador efectivo transferencia tarjeta lector",
    seccion: "mostrador",
  },
  {
    id: "item-suelto",
    tema: "Vender en el local",
    p: "¿Cómo vendo algo que no tengo cargado?",
    pasos: ["En el mostrador, tocá “Ítem suelto”.", "Poné un nombre y el precio.", "Tocá “Sumar” y cobrá como siempre."],
    nota: "Un ítem suelto no baja stock, porque no es un producto cargado.",
    palabras: "varios sin cargar no figura no aparece",
    seccion: "mostrador",
  },
  {
    id: "anular",
    tema: "Vender en el local",
    p: "Me equivoqué en una venta. ¿Cómo la anulo?",
    pasos: ["En el mostrador, bajá hasta “Ventas de hoy”.", "Buscá la venta y tocá “Anular”.", "Confirmá. El stock vuelve solo."],
    palabras: "error borrar cancelar deshacer equivocado",
    seccion: "mostrador",
  },
  {
    id: "devolucion",
    tema: "Vender en el local",
    p: "¿Cómo hago una devolución?",
    pasos: ["En el mostrador, tocá “Devolución de un producto”.", "Buscá la venta por su número, el producto o el cliente.", "Elegí qué te devuelve y cuántos.", "Confirmá: el producto vuelve al stock y la plata devuelta queda anotada."],
    palabras: "devolver plata reintegro arrepentido fallado",
    seccion: "mostrador",
  },
  {
    id: "cambio",
    tema: "Vender en el local",
    p: "¿Cómo cambio un producto por otro?",
    pasos: ["En el mostrador, tocá “Cambio de un producto”.", "Buscá la venta y marcá qué trae el cliente.", "Elegí qué se lleva.", "Se cobra o se devuelve solo la diferencia."],
    palabras: "talle otro diferencia",
    seccion: "mostrador",
    modulo: "cambios",
  },
  {
    id: "espera",
    tema: "Vender en el local",
    p: "El cliente se olvidó algo. ¿Puedo atender a otro mientras tanto?",
    pasos: ["Con la venta armada, tocá “Dejar en espera”.", "Atendé al siguiente.", "Cuando vuelva, tocá “Retomar” y seguí donde estabas."],
    palabras: "pausar guardar fila",
    seccion: "mostrador",
    modulo: "ventas_espera",
  },
  {
    id: "dos-medios",
    tema: "Vender en el local",
    p: "¿Y si paga una parte en efectivo y otra por transferencia?",
    pasos: ["Al cobrar, tocá “Paga con dos medios”.", "Elegí los dos medios y cuánto va en uno: el resto se calcula solo.", "Registrá la venta."],
    palabras: "mitad combinado mixto tarjeta",
    seccion: "mostrador",
    modulo: "dos_medios",
  },
  {
    id: "sin-internet",
    tema: "Vender en el local",
    p: "Se cortó internet. ¿Puedo seguir vendiendo?",
    pasos: ["Sí, si ya tenías abierto el mostrador: no cierres ni recargues la página.", "La venta queda guardada en ese equipo.", "Cuando vuelve la conexión, se registra sola."],
    nota: "Sin internet no se puede cobrar con QR, anotar pedidos, hacer presupuestos ni manejar los turnos.",
    palabras: "conexión wifi corte sin señal",
    seccion: "mostrador",
  },
  {
    id: "fiado",
    tema: "Vender en el local",
    p: "¿Cómo anoto lo que me deben y registro un pago?",
    pasos: [
      "Al cobrar en el mostrador, elegí “Cuenta corriente” y el cliente. Si es nuevo, lo sumás ahí mismo.",
      "Cuando te paga, entrá a Clientes y cuenta corriente y elegilo.",
      "En “Registrar un pago”, poné el monto y cómo pagó. Puede ser una parte.",
    ],
    nota: "Desde ahí también podés recordarle el pago por WhatsApp.",
    palabras: "fiado deuda debe cuenta corriente cobrar saldo",
    seccion: "clientes",
  },
  {
    id: "presupuesto",
    tema: "Vender en el local",
    p: "¿Cómo hago un presupuesto?",
    pasos: ["Armá la lista en el mostrador, como si fuera una venta.", "Tocá “Hacer un presupuesto” y completá los datos.", "Mandalo por WhatsApp, imprimilo o guardalo en PDF.", "Si lo aceptan, buscalo en Presupuestos y cobralo con esos precios."],
    palabras: "cotización cotizar pdf",
    seccion: "presupuestos",
  },
  {
    id: "pedido",
    tema: "Vender en el local",
    p: "¿Cómo anoto un pedido por teléfono o con envío?",
    pasos: ["Armá la lista en el mostrador.", "Tocá “Anotar como pedido”.", "Poné a nombre de quién, para cuándo y, si va con envío, la dirección.", "Seguilo en Pedidos y envíos hasta entregarlo."],
    palabras: "delivery encargo llevar envío whatsapp",
    seccion: "encargos",
  },
  {
    id: "responder-reserva",
    tema: "Reservas de VeciRed",
    p: "Me llegó una reserva. ¿Qué hago?",
    pasos: ["Entrá a Reservas.", "Fijate que tengas el producto y tocá “Aceptar”.", "Separalo: el cliente pasa en el horario que eligió."],
    nota: "Tenés 2 horas de tu horario de atención para responder. Si no, la reserva vence sola.",
    palabras: "aceptar rechazar responder tiempo vence",
    seccion: "reservas",
  },
  {
    id: "entregar",
    tema: "Reservas de VeciRed",
    p: "¿Cómo entrego una reserva?",
    pasos: ["Pedile al cliente el código de 4 números que ve en “Mis reservas”.", "Escribilo en la reserva.", "Tocá “Confirmar retiro”."],
    nota: "Si no tiene el código y te paga en el local, tocá “Entregar sin código” y elegí el motivo. Queda registrado y al cliente le llega un aviso.",
    palabras: "código retiro retirar entrega no tiene celular",
    seccion: "reservas",
  },
  {
    id: "no-lo-tengo",
    tema: "Reservas de VeciRed",
    p: "Me reservaron algo que no tengo. ¿Qué hago?",
    pasos: ["En la reserva, elegí qué otros productos le ofrecés.", "Tocá “Ofrecer al cliente”: elige el que le sirve o cancela.", "Si no tenés nada parecido, tocá “Rechazar”."],
    palabras: "agotado sin stock alternativa ofrecer otro parecido",
    seccion: "reservas",
  },
  {
    id: "no-vino",
    tema: "Reservas de VeciRed",
    p: "El cliente no vino a retirar. ¿Qué pasa con el producto?",
    pasos: ["El cliente puede elegir otro horario una sola vez, antes de que cierres. Te avisamos.", "Si no lo hace, la reserva se cancela sola.", "El producto vuelve a tu stock."],
    palabras: "no retiró faltó plantado cancelar",
    seccion: "reservas",
  },
  {
    id: "avisos",
    tema: "Reservas de VeciRed",
    p: "¿Cómo recibo los avisos en el celular?",
    pasos: ["Entrá a Reservas o tocá la campanita desde el celular.", "Activá los avisos y aceptá el permiso que pide el navegador.", "Repetilo en cada celular o compu donde los quieras."],
    nota: "En iPhone, primero instalá VeciRed: en Safari, botón Compartir y “Agregar a inicio”.",
    palabras: "notificaciones campana sonido iphone android no me llegan",
    seccion: "reservas",
  },
  {
    id: "subir-precios",
    tema: "Mercadería y precios",
    p: "¿Cómo aumento muchos precios juntos?",
    pasos: ["En Productos y stock, tocá “Subir precios”.", "Elegí qué productos: todos, los de un proveedor, un grupo o una marca.", "Poné el porcentaje y cómo redondear.", "Mirá cómo queda cada uno y confirmá."],
    nota: "Para bajar precios, poné el número con un menos adelante: -10.",
    palabras: "aumento porcentaje inflación remarcar cambiar bajar",
    seccion: "productos",
    href: "/panel/productos/precios",
  },
  {
    id: "compra",
    tema: "Mercadería y precios",
    p: "Me llegó mercadería. ¿Cómo la cargo?",
    pasos: ["Entrá a Compras y proveedores.", "Elegí el proveedor y sumá los productos, con cuántos llegaron y cuánto te costaron.", "Si querés, completá los datos de la factura.", "Tocá “Registrar compra”: sube el stock y queda el costo."],
    palabras: "proveedor factura remito costo ingreso stock entrada",
    seccion: "compras",
  },
  {
    id: "deudas",
    tema: "Mercadería y precios",
    p: "¿Cómo llevo lo que les debo a mis proveedores?",
    pasos: ["Al cargar la compra, elegí que la pagás en cuenta corriente o poné cuándo vence.", "Entrá a “Cuánto les debo” para ver qué está vencido y qué vence pronto.", "Anotá los pagos ahí, enteros o en partes."],
    palabras: "deuda pagar vencimiento cuenta corriente",
    seccion: "deudas",
  },
  {
    id: "reponer",
    tema: "Mercadería y precios",
    p: "¿Cómo sé qué tengo que pedir?",
    pasos: ["Entrá a Qué reponer: está lo que se terminó y lo que está por terminarse, con cuánto pedir.", "Elegí el proveedor y los productos.", "Mandá el pedido por WhatsApp o copiá el texto."],
    palabras: "faltantes pedido stock mínimo comprar proveedor",
    seccion: "reponer",
  },
  {
    id: "contar",
    tema: "Mercadería y precios",
    p: "El stock no coincide con lo que tengo. ¿Cómo lo corrijo?",
    pasos: [
      "Si es un solo producto, cambiale la cantidad en Productos y stock.",
      "Si son varios, usá Contar stock: pasá los códigos con la cámara o el lector, o buscalos por nombre.",
      "Tocá “Revisar y aplicar” para ver las diferencias y corregirlas de una vez.",
    ],
    palabras: "inventario diferencia faltante corregir ajustar recuento",
    seccion: "conteo",
  },
  {
    id: "perdida",
    tema: "Mercadería y precios",
    p: "Se rompió o se venció algo. ¿Dónde lo anoto?",
    pasos: ["Entrá a Roturas y pérdidas.", "Elegí el producto, cuántos fueron y qué pasó.", "Tocá “Anotar pérdida”: baja el stock y ves cuánta plata perdés por mes."],
    palabras: "roto robo falta merma vencido tirar",
    seccion: "perdidas",
  },
  {
    id: "oferta",
    tema: "Mercadería y precios",
    p: "¿Cómo publico una oferta?",
    pasos: ["Entrá a Ofertas.", "Elegí el producto y cuánto lo rebajás.", "Poné hasta cuándo vale. Si querés que empiece otro día, elegí la fecha.", "Tocá “Publicar oferta”."],
    palabras: "descuento rebaja promoción programar portada",
    seccion: "ofertas",
  },
  {
    id: "etiquetas",
    tema: "Mercadería y precios",
    p: "¿Cómo imprimo etiquetas de precios?",
    pasos: ["En Productos y stock, tocá “Etiquetas de precios”.", "Elegí los productos y cuántas copias.", "Elegí el tamaño, imprimí la hoja y recortalas."],
    palabras: "góndola código de barras imprimir cartelitos",
    seccion: "productos",
    href: "/panel/productos/etiquetas",
  },
  {
    id: "gasto-caja",
    tema: "Caja y números",
    p: "Saqué plata de la caja. ¿Cómo lo anoto?",
    pasos: ["Entrá a Ventas y caja, en “Gastos, retiros e ingresos”.", "Elegí si fue un gasto, un retiro o un ingreso.", "Poné el monto y qué fue."],
    nota: "Si no lo anotás, al cerrar la caja aparece como faltante.",
    palabras: "retiro gasto pagar sacar cambio ingreso",
    seccion: "caja",
  },
  {
    id: "cerrar-caja",
    tema: "Caja y números",
    p: "¿Cómo cierro la caja?",
    pasos: ["Contá el efectivo que hay.", "En Ventas y caja, poné cuánto dejás en la caja y cuánto sacás, sin contar lo que dejás.", "Cerrá: ves si sobró o faltó, y podés imprimir el resumen o mandarlo por WhatsApp."],
    nota: "Si usás turnos por cajero, cada uno abre y cierra el suyo desde el mostrador.",
    palabras: "cierre arqueo turno contar efectivo diferencia",
    seccion: "caja",
  },
  {
    id: "cuanto-gane",
    tema: "Caja y números",
    p: "¿Cómo sé cuánto gané?",
    pasos: ["Entrá a “Cuánto gané este mes”.", "Cargá los gastos del mes: alquiler, sueldos, luz. Los del mes anterior se pueden copiar.", "Ves lo que vendiste, menos lo que te costó y los gastos."],
    nota: "Para que la cuenta sirva, los productos tienen que tener cargado su costo.",
    palabras: "ganancia gastos rentabilidad margen costo",
    seccion: "ganancia_mes",
  },
  {
    id: "contador",
    tema: "Caja y números",
    p: "¿Cómo le paso los números a mi contador?",
    pasos: ["Entrá a Carpeta del contador.", "Bajá el Excel del mes y mandáselo.", "O creale un enlace: entra cuando lo necesita, sin cuenta y sin poder cambiar nada. Lo crea el dueño y lo saca cuando quiere."],
    palabras: "contadora excel planilla iva impuestos facturas estudio",
    seccion: "contador",
  },
  {
    id: "sumar-equipo",
    tema: "Equipo y configuración",
    p: "¿Cómo sumo a un empleado?",
    pasos: ["Entrá a Equipo.", "Poné el mail de la persona y elegí qué puede hacer.", "Tocá “Sumar al equipo” y avisale por WhatsApp o mail.", "Entra con su propia cuenta, creada con ese mail."],
    palabras: "encargado empleados permisos invitar vendedor persona",
    seccion: "equipo",
  },
  {
    id: "codigos",
    tema: "Equipo y configuración",
    p: "¿Cómo evito que anulen ventas o cambien precios sin permiso?",
    pasos: ["Entrá a Seguridad y registro.", "Creá tu código y, si querés, uno para el encargado.", "En “¿Qué pide código?”, marcá lo que hay que autorizar y guardá."],
    nota: "Ahí mismo está el registro de todo lo que se hizo y quién fue.",
    palabras: "pin autorización control registro robo permiso",
    seccion: "seguridad",
  },
  {
    id: "impresora",
    tema: "Equipo y configuración",
    p: "¿Cómo conecto la impresora de tickets?",
    pasos: ["Desde la compu o el celular donde cobrás, entrá a Impresora y cajón.", "Elegí cómo imprime ese equipo.", "Tocá “Imprimir uno de prueba”."],
    nota: "Se configura en cada equipo por separado.",
    palabras: "ticket ticketera cajón comandera no imprime",
    seccion: "impresora",
  },
  {
    id: "sugerencias-rubro",
    tema: "Equipo y configuración",
    p: "¿Cómo armo el panel para mi rubro?",
    pasos: ["Entrá a Mi gestión.", "En Sugerencias, buscá y tocá tu rubro.", "Mirá qué se prende, cambiá lo que quieras y tocá “Usar este panel”."],
    nota: "Lo puede hacer solo el dueño. Podés elegir otro rubro cuando quieras: no se borra nada.",
    palabras: "sugerencia rubro kiosco ferretería almacén configurar empezar funciones",
    seccion: "gestion",
  },
  {
    id: "apagar-funciones",
    tema: "Equipo y configuración",
    p: "Veo cosas que no uso. ¿Las puedo sacar?",
    pasos: ["Entrá a Mi gestión.", "Apagá lo que no uses y guardá los cambios."],
    nota: "Apagar no borra nada: si volvés a prender una función, está todo como lo dejaste.",
    palabras: "ocultar esconder prender activar funciones no aparece simplificar",
    seccion: "gestion",
  },
  {
    id: "contrasena",
    tema: "Equipo y configuración",
    p: "¿Cómo cambio mi mail o mi contraseña?",
    pasos: ["Entrá a Mi perfil.", "Abrí “Mail y contraseña”.", "Si cambiás el mail, confirmalo con el link que te mandamos."],
    palabras: "clave acceso cuenta perfil olvidé",
    seccion: "resumen",
    href: "/cuenta",
  },
];

/** Qué falta para usar lo que explica: nada, prenderlo en Mi gestión o el plan. */
export type EstadoArticulo = "ok" | "apagada" | "fuera-del-plan";
export type ArticuloVisible = Articulo & { estado: EstadoArticulo; href: string; abre: string };

type SeccionAyuda = { id: string; nombre: string; href: string };

/** Los que le sirven a esta persona: sin permiso para una sección, no se le explica. */
export function articulosPara<S extends SeccionAyuda>(secciones: S[], estadoDe: (s: S) => EstadoArticulo | "sin-permiso", usa: (modulo: string) => boolean): ArticuloVisible[] {
  return ARTICULOS.flatMap((a) => {
    const s = secciones.find((x) => x.id === a.seccion);
    const estado = s ? estadoDe(s) : "sin-permiso";
    if (!s || estado === "sin-permiso") return [];
    return [{ ...a, estado: estado === "ok" && a.modulo && !usa(a.modulo) ? ("apagada" as const) : estado, href: a.href ?? s.href, abre: a.href === "/cuenta" ? "Mi perfil" : a.href ? "esa pantalla" : s.nombre }];
  });
}

// Palabras de toda pregunta, que no dicen qué se busca.
const VACIAS = new Set("como hago hacer puedo quiero para que un una el la los las de del a al en mi me se con y o por donde cuando necesito".split(" "));

/** Busca en la pregunta, sus otras palabras y los pasos. Primero lo que lo dice en la pregunta. */
export function buscarAyuda<T extends Articulo>(lista: T[], q: string): { lista: T[]; aprox: boolean } {
  const limpio = q
    .replace(/[¿?¡!.,]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !VACIAS.has(w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")))
    .join(" ");
  if (!limpio) return { lista, aprox: false };
  const corto = buscarCorrigiendo(lista, (a) => `${a.p} ${a.palabras}`, limpio);
  if (corto.lista.length && !corto.aprox) return { lista: corto.lista, aprox: false };
  const largo = buscarCorrigiendo(lista, (a) => `${a.p} ${a.palabras} ${a.pasos.join(" ")} ${a.nota ?? ""}`, limpio);
  return largo.lista.length && !largo.aprox ? { lista: largo.lista, aprox: false } : { lista: corto.lista, aprox: corto.aprox };
}
