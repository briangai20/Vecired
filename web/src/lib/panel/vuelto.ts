// El vuelto en el mostrador cuando pagan en efectivo. Está acá para probarlo
// (vuelto.test.ts).

// Billetes con los que se suele redondear (en pesos).
const REDONDEOS = [1000, 2000, 10000, 20000];

// Montos con los que probablemente paguen: el siguiente múltiplo de cada
// billete por encima del total (sin repetir y de menor a mayor, hasta 4).
export function pagosSugeridos(total: number) {
  if (!(total > 0)) return [];
  const montos = new Set<number>();
  for (const b of REDONDEOS) {
    const m = Math.ceil(total / b) * b;
    if (m > total) montos.add(m);
  }
  return [...montos].sort((a, b) => a - b).slice(0, 4);
}

// Lo que hay que devolver. null si todavía no alcanza (o no se escribió nada).
export function calcularVuelto(total: number, pagaCon: number) {
  if (!(pagaCon > 0) || pagaCon < total) return null;
  return Math.round((pagaCon - total) * 100) / 100;
}
