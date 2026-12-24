// Códigos de autorización (supabase/44_codigos_registro_y_caja.sql): el dueño
// elige dos códigos (el suyo y el del encargado) y qué acciones los piden. La
// base corta la acción con "PIDE_CODIGO:<accion>" si hace falta y no se
// desbloqueó; acá se traduce a un mensaje que empieza con 🔒, y el panel abre
// la ventanita para poner el código y vuelve a intentar.

export type AccionCodigo =
  | "anular"
  | "devolver"
  | "precios"
  | "precio_venta"
  | "stock"
  | "compras"
  | "caja"
  | "borrar"
  | "retiros"
  | "absorbido"
  | "cajon"
  | "datos"
  | "comercio";

// En el orden en que se muestran en Seguridad.
export const ACCIONES_CODIGO: { v: AccionCodigo; t: string; detalle: string }[] = [
  { v: "anular", t: "Anular una venta", detalle: "Vuelve el stock y la venta queda anulada." },
  { v: "devolver", t: "Devolver productos de una venta", detalle: "Sale plata de la caja o baja lo que debe el cliente." },
  { v: "precio_venta", t: "Cobrar con otro precio en el mostrador", detalle: "Cuando se cambia el precio de un producto al venderlo." },
  { v: "precios", t: "Cambiar precios de venta o de compra", detalle: "En la ficha del producto, subir precios, cambios en bloque o la planilla." },
  { v: "stock", t: "Cambiar el stock a mano", detalle: "No pide código al vender, comprar ni devolver." },
  { v: "compras", t: "Modificar o borrar facturas de compra", detalle: "Los datos de la factura del proveedor." },
  { v: "caja", t: "Borrar movimientos de la caja", detalle: "Gastos, retiros o ingresos ya anotados." },
  { v: "retiros", t: "Anotar gastos y retiros de la caja", detalle: "Cada vez que sale plata de la caja." },
  { v: "absorbido", t: "Absorber plata por falta de cambio", detalle: "Cuando se le bonifica algo al cliente porque no hay vuelto." },
  { v: "cajon", t: "Abrir el cajón sin una venta", detalle: "Desde el botón del mostrador, con la impresora de tickets conectada." },
  { v: "borrar", t: "Borrar productos o clientes", detalle: "" },
  { v: "datos", t: "Cambiar el nombre de un producto", detalle: "" },
  { v: "comercio", t: "Cambiar los datos del comercio", detalle: "Nombre, dirección, rubro o WhatsApp." },
];

export const EXIGIR_POR_DEFECTO: AccionCodigo[] = ["anular", "devolver", "precios", "precio_venta", "stock", "compras", "caja", "borrar"];

// Textos del registro de cambios para cada acción (incluye las que solo se anotan).
export const NOMBRE_ACCION: Record<string, string> = {
  anular: "Anuló una venta",
  devolver: "Devolución",
  precios: "Cambió un precio",
  precio_venta: "Vendió con otro precio",
  stock: "Cambió el stock a mano",
  compras: "Factura de compra",
  caja: "Borró de la caja",
  retiros: "Gasto o retiro",
  caja_ingreso: "Ingreso a la caja",
  absorbido: "Absorbido sin cambio",
  borrar: "Borró",
  datos: "Cambió un nombre",
  comercio: "Datos del comercio",
  cierre: "Cierre de caja",
  turno: "Turno de cajero",
  cajon: "Abrió el cajón",
  codigos: "Códigos",
  codigo_incorrecto: "Código incorrecto",
  ingreso: "Ingreso fuera de horario",
  ingreso_incorrecto: "Código de ingreso incorrecto",
};

export const MARCA_CODIGO = "🔒 ";

const PIDE = /PIDE_CODIGO:([a-z_]+)/;

// "PIDE_CODIGO:precios" -> "🔒 Para cambiar precios hace falta el código…". Si no, null.
export function mensajeCodigo(mensaje: string | null | undefined): string | null {
  const m = mensaje ? PIDE.exec(mensaje) : null;
  if (!m) return null;
  const accion = ACCIONES_CODIGO.find((a) => a.v === m[1]);
  return `${MARCA_CODIGO}${accion ? `“${accion.t}”` : "Esto"} necesita el código del dueño o del encargado.`;
}

export const pideCodigo = (error: string | null | undefined) => !!error && (error.startsWith(MARCA_CODIGO) || PIDE.test(error));

// Código válido: de 4 a 8 números.
export const codigoValido = (c: string) => /^\d{4,8}$/.test(c);
