import { describe, expect, it } from "vitest";
import { correrMes, cuentaDelMes, esMes, inicioMes, juntar, nombreMes } from "./ganancia-mes";

const base = { local: 0, productos: [], reservas: [], costos: new Map<number, number>(), perdidas: 0, absorbido: 0, caja: [], otros: [] };

describe("cuánto gané este mes", () => {
  it("resta el costo y todos los gastos, y suma las reservas", () => {
    const c = cuentaDelMes({
      ...base,
      local: 1000,
      productos: [{ productoId: 1, unidades: 10, vendido: 1000 }],
      reservas: [{ productoId: 1, unidades: 2, vendido: 200 }],
      costos: new Map([[1, 60]]),
      perdidas: 30,
      absorbido: 10,
      caja: [{ concepto: "Bolsas", monto: 40 }],
      otros: [{ concepto: "Alquiler", monto: 100 }],
    });
    expect(c).toMatchObject({ vendido: 1200, reservas: 200, costo: 720, dejaron: 480, gastos: 180, ganancia: 300, margen: 25, sinCosto: 0, hayCuenta: true });
  });
  it("lo vendido sin costo no se cuenta como ganancia", () => {
    const c = cuentaDelMes({ ...base, local: 500, productos: [{ productoId: 1, unidades: 1, vendido: 300 }, { productoId: null, unidades: 1, vendido: 200 }], costos: new Map([[1, 100]]) });
    expect(c).toMatchObject({ vendido: 500, sinCosto: 200, costo: 100, ganancia: 200 });
  });
  it("los descuentos de la venta bajan la ganancia", () => {
    expect(cuentaDelMes({ ...base, local: 90, productos: [{ productoId: 1, unidades: 1, vendido: 100 }], costos: new Map([[1, 50]]) }).ganancia).toBe(40);
  });
  it("puede dar pérdida, y sin costos avisa que no hay cuenta", () => {
    expect(cuentaDelMes({ ...base, local: 100, productos: [{ productoId: 1, unidades: 1, vendido: 100 }], costos: new Map([[1, 50]]), otros: [{ concepto: "Luz", monto: 80 }] }).ganancia).toBe(-30);
    expect(cuentaDelMes({ ...base, local: 100, productos: [{ productoId: 1, unidades: 1, vendido: 100 }] })).toMatchObject({ hayCuenta: false, margen: null });
    expect(cuentaDelMes(base).seMovio).toBe(false);
  });
  it("junta los gastos con el mismo nombre", () => {
    expect(juntar([{ id: 1, concepto: "Bolsas", monto: 10 }, { id: 2, concepto: "Flete", monto: 50 }, { id: 3, concepto: "bolsas ", monto: 5.5 }])).toEqual([
      { concepto: "Flete", monto: 50, ids: [2] },
      { concepto: "Bolsas", monto: 15.5, ids: [1, 3] },
    ]);
  });
  it("se mueve entre meses", () => {
    expect(correrMes("2026-12", 1)).toBe("2027-01");
    expect(correrMes("2027-01", -1)).toBe("2026-12");
    expect([esMes("2026-13"), esMes("2026-07"), esMes(undefined)]).toEqual([false, true, false]);
    expect(inicioMes("2026-12")).toBe("2026-12-01T03:00:00.000Z");
    expect(nombreMes("2026-12")).toBe("diciembre de 2026");
  });
});
