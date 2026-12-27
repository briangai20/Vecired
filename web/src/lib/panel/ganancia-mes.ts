// Cuánto gané este mes: lo vendido, menos lo que costó y los gastos.
// Probado en ganancia-mes.test.ts.

export type VendidoMes = { productoId: number | null; unidades: number; vendido: number };
export type GastoMes = { concepto: string; monto: number };

const r2 = (n: number) => Math.round(n * 100) / 100;
const suma = (xs: number[]) => xs.reduce((t, x) => t + x, 0);

export function cuentaDelMes(d: {
  local: number; // lo cobrado en el mostrador, ya con descuentos y devoluciones
  productos: VendidoMes[]; // lo vendido en el mostrador, por producto
  reservas: VendidoMes[]; // las reservas de VeciRed retiradas
  costos: Map<number, number>;
  perdidas: number; // a costo
  absorbido: number; // lo que el comercio dejó de cobrar (por ejemplo, por falta de vuelto)
  caja: GastoMes[]; // gastos de la caja que no fueron mercadería
  otros: GastoMes[]; // los que no salieron de la caja
}) {
  const reservas = suma(d.reservas.map((x) => x.vendido));
  let costo = 0;
  let sinCosto = 0; // vendido de productos sin costo cargado: no se puede saber cuánto dejó
  for (const x of [...d.productos, ...d.reservas]) {
    const c = x.productoId != null ? d.costos.get(x.productoId) : undefined;
    if (c != null && c > 0) costo += c * x.unidades;
    else sinCosto += x.vendido;
  }
  const vendido = d.local + reservas;
  const dejaron = vendido - sinCosto - costo;
  const gastos = suma(d.caja.map((g) => g.monto)) + suma(d.otros.map((g) => g.monto)) + d.perdidas + d.absorbido;
  const conCosto = vendido - sinCosto;
  return {
    vendido: r2(vendido),
    local: r2(d.local),
    reservas: r2(reservas),
    sinCosto: r2(sinCosto),
    costo: r2(costo),
    dejaron: r2(dejaron),
    gastos: r2(gastos),
    ganancia: r2(dejaron - gastos),
    // De cada $ 100 que vende (con costo cargado), cuánto le queda.
    margen: conCosto > 0 ? Math.round(((dejaron - gastos) / conCosto) * 100) : null,
    // Sin ningún costo cargado no hay cuenta que mostrar.
    hayCuenta: costo > 0,
    seMovio: vendido !== 0 || gastos !== 0,
  };
}

// Los gastos de la caja con el mismo nombre van en un solo renglón.
export function juntar<T extends GastoMes & { id: number }>(gastos: T[]) {
  const m = new Map<string, { concepto: string; monto: number; ids: number[] }>();
  for (const g of gastos) {
    const k = g.concepto.trim().toLowerCase();
    const x = m.get(k) ?? { concepto: g.concepto.trim(), monto: 0, ids: [] };
    m.set(k, { ...x, monto: r2(x.monto + g.monto), ids: [...x.ids, g.id] });
  }
  return [...m.values()].sort((a, b) => b.monto - a.monto);
}

// Los meses van como "2026-12".
export const esMes = (m: string | undefined): m is string => /^20\d\d-(0[1-9]|1[0-2])$/.test(m ?? "");
export function correrMes(mes: string, n: number) {
  const t = Number(mes.slice(0, 4)) * 12 + Number(mes.slice(5)) - 1 + n;
  return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, "0")}`;
}
export const inicioMes = (mes: string) => `${mes}-01T03:00:00.000Z`; // medianoche en Argentina
export const nombreMes = (mes: string) => new Date(`${mes}-15T12:00:00Z`).toLocaleDateString("es-AR", { month: "long", year: "numeric", timeZone: "UTC" });
