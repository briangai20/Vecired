import { describe, expect, it } from "vitest";
import { cuentaTurno, diferenciaCierre, efectivoEsperado } from "./caja";

describe("cuentaTurno", () => {
  it("suma ventas, cobros de fiado y movimientos por medio de pago", () => {
    const c = cuentaTurno({
      ventas: [
        { total: 1000, medio_pago: "efectivo" },
        { total: 500, medio_pago: "transferencia" },
        { total: 300, medio_pago: "fiado" },
      ],
      cobros: [{ monto: -200, medio_pago: null }],
      movimientos: [
        { tipo: "gasto", monto: 100, medio_pago: "efectivo" },
        { tipo: "ingreso", monto: 50, medio_pago: "efectivo" },
        { tipo: "retiro", monto: 400, medio_pago: "efectivo" },
      ],
    });
    expect(c.porMedio).toEqual({ efectivo: 750, transferencia: 500 });
    expect(c).toMatchObject({ vendido: 1800, fiado: 300, cobrado: 200, entradas: 50, salidas: 500, entro: 1250, efectivo: 750 });
  });

  it("lo absorbido por falta de cambio no entra a la caja", () => {
    const c = cuentaTurno({
      ventas: [{ total: 1050, medio_pago: "efectivo", absorbido: 50 }],
      cobros: [],
      movimientos: [{ tipo: "absorbido", monto: 20, medio_pago: "efectivo", concepto: "sin cambio" } as never],
    });
    expect(c.absorbido).toBe(70);
    expect(c.efectivo).toBe(980);
    expect(c.entro).toBe(980);
    expect(c.vendido).toBe(1050);
  });

  it("lo fiado no entra a la caja", () => {
    const c = cuentaTurno({ ventas: [{ total: 800, medio_pago: "fiado" }], cobros: [], movimientos: [] });
    expect(c.porMedio).toEqual({});
    expect(c.entro).toBe(0);
    expect(c.efectivo).toBe(0);
  });

  it("acepta montos que vienen como texto de la base", () => {
    const c = cuentaTurno({ ventas: [{ total: "1250.50", medio_pago: "efectivo" }], cobros: [{ monto: "-49.50", medio_pago: "qr" }], movimientos: [{ tipo: "gasto", monto: "0.50", medio_pago: "efectivo" }] });
    expect(c.porMedio).toEqual({ efectivo: 1250, qr: 49.5 });
    expect(c.entro).toBe(1299.5);
  });

  it("sin movimientos da todo en cero", () => {
    expect(cuentaTurno({ ventas: [], cobros: [], movimientos: [] })).toEqual({ porMedio: {}, vendido: 0, fiado: 0, cobrado: 0, entradas: 0, salidas: 0, devuelto: 0, absorbido: 0, entro: 0, efectivo: 0 });
  });
});

describe("cierre de caja", () => {
  it("el esperado suma el fondo con el que abrió", () => {
    expect(efectivoEsperado(750, 2000)).toBe(2750);
  });
  it("la diferencia es negativa si falta y positiva si sobra", () => {
    expect(diferenciaCierre(2700, 2750)).toBe(-50);
    expect(diferenciaCierre(2800, 2750)).toBe(50);
    expect(diferenciaCierre(2750, 2750)).toBe(0);
  });
});

describe("cuentaTurno con devoluciones", () => {
  it("lo devuelto sale de la caja por su medio; lo que va a la cuenta del cliente, no", () => {
    const c = cuentaTurno({
      ventas: [{ total: 1000, medio_pago: "efectivo" }],
      cobros: [],
      movimientos: [],
      devoluciones: [
        { total: 300, medio_pago: "efectivo" },
        { total: "200", medio_pago: "cuenta" },
      ],
    });
    expect(c.porMedio).toEqual({ efectivo: 700 });
    expect(c).toMatchObject({ vendido: 1000, devuelto: 300, entro: 700, efectivo: 700 });
  });
});
