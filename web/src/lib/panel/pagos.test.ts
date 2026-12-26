import { describe, expect, it } from "vitest";
import { cuentaTurno } from "./caja";
import { nombrePago, partesPago, restoDe } from "./pagos";
import { aplicarPromos, type Promo } from "./promos-mostrador";
import { renglonesTicket } from "./ticket";

const venta = { total: 11000, medio_pago: "efectivo", medio2: "transferencia", monto2: "7000.00" };

describe("pagar con dos medios", () => {
  it("reparte el total sin perder centavos", () => {
    expect(partesPago(venta)).toEqual([{ medio: "efectivo", monto: 4000 }, { medio: "transferencia", monto: 7000 }]);
    expect(partesPago({ total: 100.1, medio_pago: "debito", medio2: "efectivo", monto2: 33.37 })[0].monto).toBe(66.73);
    expect(partesPago({ total: 500, medio_pago: "qr", medio2: null, monto2: null })).toEqual([{ medio: "qr", monto: 500 }]);
  });
  it("lo cuenta con palabras", () => {
    expect(nombrePago({ total: 500, medio_pago: "qr" })).toBe("QR");
    expect(nombrePago(venta).replace(/\s/g, " ")).toBe("Efectivo $ 4.000 + Transferencia $ 7.000");
  });
  it("calcula el resto, y no deja poner nada ni todo con uno", () => {
    expect(restoDe(11000, "4000")).toBe(7000);
    expect(restoDe(11000, "4.000,50")).toBe(6999.5);
    expect(restoDe(11000, "40.50")).toBe(10959.5);
    expect(restoDe(2000000, "1.000.000")).toBe(1000000);
    for (const t of ["", "0", "11000", "12000", "abc"]) expect(restoDe(11000, t)).toBeNull();
  });
  it("la caja suma cada parte en su medio y la venta una sola vez", () => {
    const c = cuentaTurno({ ventas: [venta, { total: 1000, medio_pago: "efectivo", absorbido: 10 }], cobros: [], movimientos: [] });
    expect(c.porMedio).toEqual({ efectivo: 4990, transferencia: 7000 });
    expect([c.vendido, c.efectivo, c.entro]).toEqual([12000, 4990, 11990]);
  });
  it("un descuento por medio de pago vale solo si los dos lo tienen", () => {
    const promo = (medios: string[]) => [{ id: 1, nombre: "10%", tipo: "descuento", modo: null, producto: null, lleva: null, paga: null, porcentaje: 10, precio: null, items: [], medios, dias: [], minimo: 0, hasta: null }] as unknown as Promo[];
    const d = (medios: string[], medio: string) => aplicarPromos([{ producto: 1, cantidad: 1, precio: 1000 }], promo(medios), { medio, dia: 1, hoy: "2026-12-26" }).descuento;
    expect(d(["efectivo"], "efectivo")).toBe(100);
    expect(d(["efectivo"], "efectivo+transferencia")).toBe(0);
    expect(d(["efectivo", "transferencia"], "efectivo+transferencia")).toBe(100);
    expect(d([], "efectivo+transferencia")).toBe(100);
  });
  it("el ticket lleva un renglón por medio", () => {
    const t = renglonesTicket({ comercio: "X", numero: 1, fecha: "", items: [], total: 11000, medio: "", pagos: partesPago(venta) }, 58, "").map((r) => r.texto.replace(/\s+/g, " "));
    expect(t).toContain("Efectivo $ 4.000");
    expect(t).toContain("Transferencia $ 7.000");
    expect(t.some((x) => x.startsWith("Pago "))).toBe(false);
  });
});
