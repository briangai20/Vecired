import { describe, expect, it } from "vitest";
import { ALICUOTAS, desglosar, LISTA_ALICUOTAS, restar, sinIVA, sumar, type Alicuota } from "./iva";

describe("IVA de las facturas A y B", () => {
  it("separa el IVA de un precio final", () => {
    expect(sinIVA(1210, "21")).toBe(1000);
    expect(sinIVA(1105, "10.5")).toBe(1000);
    expect(sinIVA(500, "exento")).toBe(500);
    expect(desglosar([{ importe: 1210, iva: "21" }], 1210)).toEqual([{ alicuota: "21", base: 1000, iva: 210 }]);
  });
  it("junta por alícuota y pone lo exento aparte", () => {
    const d = desglosar(
      [
        { importe: 605, iva: "21" },
        { importe: 300, iva: "exento" },
        { importe: 1105, iva: "10.5" },
        { importe: 605, iva: "21" },
      ],
      2615,
    );
    expect(d).toEqual([
      { alicuota: "21", base: 1000, iva: 210 },
      { alicuota: "10.5", base: 1000, iva: 105 },
      { alicuota: "exento", base: 300, iva: 0 },
    ]);
    expect(sumar(d)).toEqual({ neto: 2000, iva: 315, exento: 300, total: 2615 });
  });
  it("reparte la diferencia si los renglones no suman el total", () => {
    const d = desglosar([{ importe: 1000, iva: "21" }, { importe: 1000, iva: "10.5" }], 1999.99);
    expect(sumar(d).total).toBe(1999.99);
  });
  it("sin renglones o sin importe no inventa nada", () => {
    expect(desglosar([], 100)).toEqual([]);
    expect(desglosar([{ importe: 0, iva: "21" }], 100)).toEqual([]);
  });
  // Lo que controla ARCA: que todo sume (10048), que las bases sumen el neto
  // (10061) y que cada IVA corresponda a su alícuota, con un centavo de margen (10051).
  it("cierra siempre, con miles de ventas al azar", () => {
    let semilla = 7;
    const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
    for (let v = 0; v < 4000; v++) {
      const rs = Array.from({ length: 1 + azar(6) }, () => ({ importe: (1 + azar(5_000_000)) / 100, iva: LISTA_ALICUOTAS[azar(7)] as Alicuota }));
      const suma = Math.round(rs.reduce((t, r) => t + r.importe * 100, 0));
      const total = Math.max(1, suma - azar(3) * azar(50)) / 100;
      const d = desglosar(rs, total);
      expect(sumar(d).total).toBe(total);
      expect(new Set(d.map((x) => x.alicuota)).size).toBe(d.length);
      for (const x of d) expect(Math.abs((x.base * ALICUOTAS[x.alicuota].tasa) / 100 - x.iva)).toBeLessThanOrEqual(0.01);
    }
  });
  it("la nota que anula se lleva justo lo que queda", () => {
    const f = desglosar([{ importe: 999.99, iva: "21" }, { importe: 333.33, iva: "10.5" }], 1333.32);
    const n = desglosar([{ importe: 100.01, iva: "21" }], 100.01);
    const queda = restar(f, [n]);
    expect(sumar(queda).total).toBe(1233.31);
    expect(restar(f, [n, queda])).toEqual([]);
  });
});
