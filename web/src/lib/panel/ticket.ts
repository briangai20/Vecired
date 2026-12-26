import { plataExacta } from "@/lib/formato";
import { nombreMedio } from "./gestion";
import { cantidadDe, porUnidad, vaSuelto } from "./peso";

// El ticket angosto (rollo de 58 u 80 mm) de una venta. Primero se arma como
// renglones de letras de ancho fijo; con eso se imprime por el navegador
// (lib/panel/impresora.ts) o se manda directo a la impresora en su idioma
// (ESC/POS). Acá no hay nada del navegador, para poder probarlo.

export type AnchoRollo = 58 | 80;
export const COLUMNAS: Record<AnchoRollo, number> = { 58: 32, 80: 48 };

export type DatosTicket = {
  comercio: string;
  direccion?: string | null;
  whatsapp?: string | null;
  numero: number | null; // null: cobrada sin internet, todavía sin número
  fecha: string; // ya escrita: "23/12/2026 18:30"
  items: { nombre: string; cantidad: number; unidad?: string; importe: number; descuento?: number; promo?: string | null; precio?: number }[]; // precio: el de lista por kilo, para que no lo mueva el redondeo; importe: lo que se cobró, con la rebaja ya hecha
  total: number;
  descuento?: number;
  absorbido?: number;
  medio: string;
  pagos?: { medio: string; monto: number }[]; // pagada con dos medios: cuánto con cada uno
  cliente?: string | null;
  pagaCon?: number | null;
  vuelto?: number | null;
  devuelto?: number;
  cambio?: { numero: number; entrego: number } | null; // es el cambio de otra venta: lo que trajo y cuánto valía
  anulada?: boolean;
};

export type Renglon = { texto: string; negrita?: boolean; centro?: boolean; grande?: boolean };

// Corta un texto en renglones de hasta n letras, sin partir palabras si se puede.
export function cortar(texto: string, n: number): string[] {
  const salida: string[] = [];
  let actual = "";
  for (let palabra of texto.trim().split(/\s+/)) {
    if (actual && actual.length + 1 + palabra.length > n) {
      salida.push(actual);
      actual = "";
    }
    while (palabra.length > n) {
      salida.push(palabra.slice(0, n));
      palabra = palabra.slice(n);
    }
    actual = actual ? `${actual} ${palabra}` : palabra;
  }
  if (actual) salida.push(actual);
  return salida.length ? salida : [""];
}

// "Izquierda ......... derecha": si no entra, la izquierda sigue abajo (y si
// casi no queda lugar, la derecha va en su propio renglón).
export function dosPuntas(izq: string, der: string, n: number): string[] {
  const lugar = n - der.length - 1;
  if (lugar < Math.min(8, izq.length)) return [...cortar(izq, n), ...cortar(der, n).map((t) => t.padStart(n))];
  const sangria = /^ */.exec(izq)![0];
  const [primera, ...resto] = cortar(izq, lugar - sangria.length).map((t) => sangria + t);
  return [primera + " ".repeat(Math.max(1, n - primera.length - der.length)) + der, ...resto];
}

const centavos = (n: number) => Math.round(n * 100) / 100;

export function renglonesTicket(d: DatosTicket, ancho: AnchoRollo, pie = ""): Renglon[] {
  const n = COLUMNAS[ancho];
  const r: Renglon[] = [];
  const poner = (textos: string[], estilo: Omit<Renglon, "texto"> = {}) => textos.forEach((texto) => r.push({ texto, ...estilo }));
  const raya = () => r.push({ texto: "-".repeat(n) });

  poner(cortar(d.comercio, n / 2), { centro: true, negrita: true, grande: true });
  if (d.direccion) poner(cortar(d.direccion, n), { centro: true });
  if (d.whatsapp) poner(cortar(`WhatsApp ${d.whatsapp}`, n), { centro: true });
  raya();
  poner(dosPuntas(d.numero ? `N.º ${String(d.numero).padStart(5, "0")}` : "Sin número", d.fecha, n));
  if (!d.numero) poner(cortar("Cobrada sin internet: el número sale al volver la conexión.", n));
  if (d.anulada) r.push({ texto: "VENTA ANULADA", centro: true, negrita: true });
  raya();
  for (const i of d.items) {
    const desc = i.descuento ?? 0;
    poner(dosPuntas(vaSuelto(i.unidad) ? cantidadDe(i.cantidad, i.unidad, i.nombre) : `${i.cantidad} x ${i.nombre}`, plataExacta(centavos(i.importe + desc)), n));
    if (vaSuelto(i.unidad)) poner([`  ${plataExacta(i.precio ?? Math.round((i.importe + desc) / i.cantidad))}${porUnidad(i.unidad)}`]);
    else if (i.cantidad > 1) poner([`  ${plataExacta(centavos((i.importe + desc) / i.cantidad))} c/u`]);
    if (desc) poner(dosPuntas(`  ${i.promo ?? "Promo"}`, `-${plataExacta(centavos(desc))}`, n));
  }
  raya();
  poner(dosPuntas("TOTAL", plataExacta(d.total), n / 2), { negrita: true, grande: true });
  if (d.descuento) poner(dosPuntas("Ahorraste con promos", plataExacta(d.descuento), n));
  if (d.cambio) {
    // El total no se cobró entero: solo la diferencia.
    const dif = centavos(d.total - (d.absorbido ?? 0) - d.cambio.entrego);
    poner(dosPuntas(`Cambio de la venta N.º ${String(d.cambio.numero).padStart(5, "0")}: entregó`, `-${plataExacta(d.cambio.entrego)}`, n));
    if (d.absorbido) poner(dosPuntas("Redondeo a tu favor", `-${plataExacta(d.absorbido)}`, n));
    poner(dosPuntas(dif < 0 ? "Se te devolvió" : dif ? "Pagás" : "Diferencia", plataExacta(Math.abs(dif)), n), { negrita: true });
  } else if (d.absorbido) {
    poner(dosPuntas("Redondeo a tu favor", `-${plataExacta(d.absorbido)}`, n));
    poner(dosPuntas("Pagás", plataExacta(centavos(d.total - d.absorbido)), n), { negrita: true });
  }
  if (d.pagos && d.pagos.length > 1) for (const p of d.pagos) poner(dosPuntas(nombreMedio(p.medio), plataExacta(p.monto), n));
  else if (!d.cambio || centavos(d.total - (d.absorbido ?? 0) - d.cambio.entrego)) poner(dosPuntas(d.cambio ? "Diferencia por" : "Pago", d.medio, n));
  if (d.pagaCon) {
    poner(dosPuntas("Pagó con", plataExacta(d.pagaCon), n));
    poner(dosPuntas("Vuelto", plataExacta(d.vuelto ?? 0), n));
  }
  if (d.cliente) poner(cortar(`Cliente: ${d.cliente}`, n));
  if (d.devuelto) poner(dosPuntas("Devuelto", `-${plataExacta(d.devuelto)}`, n));
  raya();
  poner(cortar(pie.trim() || "¡Gracias por tu compra!", n), { centro: true });
  poner(cortar("No válido como factura", n), { centro: true });
  return r;
}

// ---------------------------------------------------------------------
// ESC/POS: el idioma de las impresoras de tickets
// ---------------------------------------------------------------------

// Cada marca guarda los acentos en otro lugar y muchas imprimen cualquier
// cosa: directo a la impresora van sin acentos, que sale bien en todas. Cada
// letra se cambia por una sola, para no correr las columnas.
export const sinRaros = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/º/g, "o")
    .replace(/ª/g, "a")
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—−]/g, "-")
    .replace(/…/g, ".")
    .replace(/[¡¿]/g, " ")
    .replace(/\s/g, " ")
    .replace(/[^\x20-\x7e]/g, "?");

const ESC = 0x1b;
const GS = 0x1d;

// El pulso que abre el cajón enchufado a la impresora. Según la marca, el
// cajón escucha en una pata o en la otra: se manda a las dos.
export const ABRIR_CAJON = [ESC, 0x70, 0, 25, 250, ESC, 0x70, 1, 25, 250];

export function bytesTicket(renglones: Renglon[], { cajon = false } = {}): Uint8Array<ArrayBuffer> {
  const b: number[] = [ESC, 0x40]; // empezar de cero
  if (cajon) b.push(...ABRIR_CAJON); // primero el cajón: el vuelto no espera al papel
  for (const r of renglones) {
    b.push(ESC, 0x61, r.centro ? 1 : 0, ESC, 0x45, r.negrita ? 1 : 0, GS, 0x21, r.grande ? 0x11 : 0);
    for (const c of sinRaros(r.texto)) b.push(c.charCodeAt(0));
    b.push(0x0a);
  }
  // Volver a lo normal, avanzar el papel y cortar (las que no cortan, lo ignoran).
  b.push(ESC, 0x61, 0, ESC, 0x45, 0, GS, 0x21, 0, ESC, 0x64, 4, GS, 0x56, 66, 0);
  return new Uint8Array(b);
}
