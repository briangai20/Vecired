// Las cuentas de la caja de un turno (desde el último cierre hasta ahora).
// Están acá, separadas de la pantalla, para poder probarlas (caja.test.ts).

// absorbido: lo que el comercio no cobró porque no tenía cambio (no entra a la caja).
import { partesPago } from "./pagos";

type Venta = { total: number | string; medio_pago: string; medio2?: string | null; monto2?: number | string | null; absorbido?: number | string | null };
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
      // Con dos medios de pago, cada parte a su medio.
      partesPago(v).forEach((p, i) => suma(p.medio, i ? p.monto : p.monto - abs));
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

// Todo el efectivo que había al cerrar: lo que queda en la caja más lo que se
// saca. Se preguntan por separado porque, con un solo casillero, muchos ponen lo
// que sacan y el fondo con el que abrieron aparecía como faltante.
export const contadoAlCerrar = (deja: number, saca: number) => Math.round((deja + saca) * 100) / 100;

// Diferencia del cierre (positiva: sobró; negativa: faltó).
export const diferenciaCierre = (contado: number, esperado: number) => contado - esperado;

// ---------------------------------------------------------------------
// Turnos de más de un día (la caja no se cerró a la noche)
// ---------------------------------------------------------------------
type ConFecha = { fecha: string }; // ISO
export type DatosTurno = {
  ventas: (Venta & ConFecha)[];
  cobros: (Cobro & ConFecha)[];
  movimientos: (Movimiento & ConFecha)[];
  devoluciones: (Devolucion & ConFecha)[];
};

// El día (AAAA-MM-DD) en la Argentina de una fecha ISO.
export const diaAR = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
// El último segundo de un día en la Argentina: hasta ahí llega el cierre de ese día.
export const finDelDia = (dia: string) => new Date(`${dia}T23:59:59-03:00`).toISOString();

const filtrar = (d: DatosTurno, ok: (fecha: string) => boolean): DatosTurno => ({
  ventas: d.ventas.filter((x) => ok(x.fecha)),
  cobros: d.cobros.filter((x) => ok(x.fecha)),
  movimientos: d.movimientos.filter((x) => ok(x.fecha)),
  devoluciones: d.devoluciones.filter((x) => ok(x.fecha)),
});

// Las cuentas de cada día del turno que tuvo algún movimiento, del más viejo al más nuevo.
export function cuentaPorDia(d: DatosTurno) {
  const dias = [...new Set([...d.ventas, ...d.cobros, ...d.movimientos, ...d.devoluciones].map((x) => diaAR(x.fecha)))].sort();
  return dias.map((dia) => ({ dia, cuenta: cuentaTurno(filtrar(d, (f) => diaAR(f) === dia)) }));
}

// Las cuentas del turno hasta un momento (para cerrar un día que quedó sin cerrar).
// Lo que pasó justo en ese momento o después queda para el turno siguiente.
export const cuentaHasta = (d: DatosTurno, hasta: string) => cuentaTurno(filtrar(d, (f) => new Date(f) < new Date(hasta)));
