// Las cuentas de la caja de un turno (desde el último cierre hasta ahora).
// Están acá, separadas de la pantalla, para poder probarlas (caja.test.ts).

// absorbido: lo que el comercio no cobró porque no tenía cambio (no entra a la caja).
type Venta = { total: number | string; medio_pago: string; absorbido?: number | string | null };
type Cobro = { monto: number | string; medio_pago: string | null }; // pagos de fiado: el monto viene en negativo
type Movimiento = { tipo: "gasto" | "retiro" | "ingreso" | "absorbido"; monto: number | string; medio_pago: string };
type Devolucion = { total: number | string; medio_pago: string }; // "cuenta": no sale plata de la caja

export function cuentaTurno({ ventas, cobros, movimientos, devoluciones = [] }: { ventas: Venta[]; cobros: Cobro[]; movimientos: Movimiento[]; devoluciones?: Devolucion[] }) {
  const porMedio: Record<string, number> = {};
  const suma = (m: string, n: number) => (porMedio[m] = (porMedio[m] ?? 0) + n);
  let vendido = 0;
  let fiado = 0;
  let absorbido = 0;
  for (const v of ventas) {
    vendido += Number(v.total);
    // Lo fiado no entra a la caja: va a la cuenta del cliente.
    if (v.medio_pago === "fiado") fiado += Number(v.total);
    else {
      const abs = Number(v.absorbido ?? 0) || 0;
      absorbido += abs;
      suma(v.medio_pago, Number(v.total) - abs);
    }
  }
  let cobrado = 0;
  for (const m of cobros) {
    cobrado += -Number(m.monto);
    suma(m.medio_pago ?? "efectivo", -Number(m.monto));
  }
  let salidas = 0;
  let entradas = 0;
  for (const m of movimientos) {
    const n = Number(m.monto);
    if (m.tipo === "ingreso") {
      entradas += n;
      suma(m.medio_pago, n);
    } else if (m.tipo === "absorbido") {
      // Anotado aparte en la caja (por ejemplo, al cerrar): lo absorbió el comercio.
      absorbido += n;
      suma(m.medio_pago, -n);
    } else {
      salidas += n;
      suma(m.medio_pago, -n);
    }
  }
  // Lo que se le devolvió al cliente (lo que fue a su cuenta no sale de la caja).
  let devuelto = 0;
  for (const d of devoluciones) {
    if (d.medio_pago === "cuenta") continue;
    devuelto += Number(d.total);
    suma(d.medio_pago, -Number(d.total));
  }
  return {
    porMedio,
    vendido,
    fiado,
    cobrado,
    entradas,
    salidas,
    devuelto,
    absorbido,
    // Lo que entró a la caja en el turno, por cualquier medio.
    entro: vendido - fiado - absorbido + cobrado + entradas - salidas - devuelto,
    // El efectivo que se movió en el turno (sin el fondo con el que abrió).
    efectivo: porMedio.efectivo ?? 0,
  };
}

// Efectivo que tendría que haber al cerrar: el del turno más el fondo.
export const efectivoEsperado = (efectivoTurno: number, fondo: number) => efectivoTurno + fondo;

// Diferencia del cierre (positiva: sobró; negativa: faltó).
export const diferenciaCierre = (contado: number, esperado: number) => contado - esperado;
