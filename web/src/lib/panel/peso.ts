// Venta por peso o a granel (supabase/60_venta_por_peso.sql): los productos
// que van por kilo, metro o litro aceptan cantidades con hasta 3 decimales y
// su precio, costo y stock son por kilo (metro, litro). Las cuentas van en
// centavos y milésimas, igual que en la base. Probado en peso.test.ts.

export type Unidad = "unidad" | "kg" | "metro" | "litro";
type Laxa = string | null | undefined;

export const UNIDADES: Record<Unidad, { t: string; sufijo: string; pregunta: string; campo: string; chica: string; porUno: number }> = {
  unidad: { t: "Por unidad", sufijo: "", pregunta: "¿Cuántos?", campo: "Cantidad", chica: "", porUno: 1 },
  kg: { t: "Por kilo", sufijo: "kg", pregunta: "¿Cuánto pesa?", campo: "Peso en kilos", chica: "g", porUno: 1000 },
  metro: { t: "Por metro", sufijo: "m", pregunta: "¿Cuánto mide?", campo: "Largo en metros", chica: "cm", porUno: 100 },
  litro: { t: "Por litro", sufijo: "l", pregunta: "¿Cuánto lleva?", campo: "Litros", chica: "ml", porUno: 1000 },
};

export const unidadDe = (u: Laxa): Unidad => (u === "kg" || u === "metro" || u === "litro" ? u : "unidad");
// Se pesa o se mide (no va por unidad).
export const vaSuelto = (u: Laxa) => unidadDe(u) !== "unidad";

export const redondear3 = (n: number) => Math.round(n * 1000) / 1000;
// Una cantidad que llega de la pantalla: hasta 3 decimales y dentro del límite.
// Que lo que va por unidad sea entero lo controla la base.
export const limpiarCantidad = (n: number, max: number, min = 0.001) => Math.max(min, Math.min(max, redondear3(n)));
// La cantidad como la guarda un producto: entera si va por unidad.
export const ajustar = (n: number, u: Laxa) => (vaSuelto(u) ? redondear3(n) : Math.round(n));

const numero = (n: number) => n.toLocaleString("es-AR", { maximumFractionDigits: 3, useGrouping: false });

// "38", "1,5 kg", "0,235 kg".
export const textoCantidad = (n: number, u?: Laxa) => numero(redondear3(n)) + (vaSuelto(u) ? ` ${UNIDADES[unidadDe(u)].sufijo}` : "");
// "2 × Hilo", "0,235 kg de Queso".
export const cantidadDe = (n: number, u: Laxa, nombre: string) => `${textoCantidad(n, u)} ${vaSuelto(u) ? "de" : "×"} ${nombre}`;
// Lo que va después del precio: "/kg", "/m", "/l" o nada.
export const porUnidad = (u: Laxa) => (vaSuelto(u) ? `/${UNIDADES[unidadDe(u)].sufijo}` : "");
// En la medida chica, para no confundirse: 0,235 kg → "235 g".
export function enChico(n: number, u: Laxa) {
  const x = UNIDADES[unidadDe(u)];
  return vaSuelto(u) ? `${numero(Math.round(n * x.porUno * 10) / 10)} ${x.chica}` : "";
}

// Lo que se escribe en un campo: "0,235", "0.235", ".5". null si no es un número.
export function leerCantidad(texto: string, u: Laxa): number | null {
  const t = texto.trim().replace(",", ".");
  if (!/^\d*\.?\d*$/.test(t) || !/\d/.test(t)) return null;
  return ajustar(Number(t), u);
}
// Deja solo lo que se puede escribir (hasta 3 decimales si va suelto).
export function filtrarCantidad(texto: string, u: Laxa, enteros = 5) {
  if (!vaSuelto(u)) return texto.replace(/\D/g, "").slice(0, enteros);
  const [antes, ...despues] = texto.replace(/[^\d.,]/g, "").split(/[.,]/);
  return antes.slice(0, enteros) + (despues.length ? `,${despues.join("").slice(0, 3)}` : "");
}

// Lo que vale un renglón, redondeado a centavos.
export const importeCentavos = (centavos: number, cantidad: number) => Math.round((centavos * Math.round(cantidad * 1000)) / 1000);
export const importe = (precio: number, cantidad: number) => importeCentavos(Math.round(precio * 100), cantidad) / 100;
// "Dame $ 2.000 de queso": cuánto es eso.
export const cantidadPorImporte = (pesos: number, precio: number) => (precio > 0 && pesos > 0 ? redondear3(pesos / precio) : null);

// El total de una lista mezclada: "3 unidades", "2 unidades y 0,235 kg".
export function sumarCantidades(items: { cantidad: number; unidad?: Laxa }[]) {
  const suma = new Map<Unidad, number>();
  for (const i of items) suma.set(unidadDe(i.unidad), redondear3((suma.get(unidadDe(i.unidad)) ?? 0) + i.cantidad));
  const partes = (Object.keys(UNIDADES) as Unidad[]).flatMap((u) => {
    const n = suma.get(u) ?? 0;
    return n ? [u === "unidad" ? `${n} ${n === 1 ? "unidad" : "unidades"}` : textoCantidad(n, u)] : [];
  });
  return partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : (partes[0] ?? "0 unidades");
}
