import { describe, expect, it } from "vitest";
import { mesDeCarpeta, sumarCompras, sumarFacturas, sumarIVA } from "./contador";

describe("carpeta del contador", () => {
  it("abre el mes que terminó, o el actual si el comercio es nuevo", () => {
    expect(mesDeCarpeta(undefined, "2027-01", "2026-11")).toBe("2026-12");
    expect(mesDeCarpeta(undefined, "2026-12", "2026-12")).toBe("2026-12");
    expect(mesDeCarpeta("2026-11", "2027-01", "2026-11")).toBe("2026-11");
  });
  it("no deja ir al futuro, antes del alta ni a un mes inventado", () => {
    for (const m of ["2027-02", "2026-10", "2026-13", "hola"]) expect(mesDeCarpeta(m, "2027-01", "2026-11")).toBe("2026-12");
  });
  it("las notas de crédito restan de lo facturado", () => {
    expect(sumarFacturas([{ tipo: 11, total: 1000.5 }, { tipo: 12, total: 100 }, { tipo: 13, total: 300 }])).toBe(800.5);
  });
  it("cuenta A, B y C, y el IVA solo de las que lo discriminan", () => {
    expect(sumarFacturas([{ tipo: 1, total: 1210 }, { tipo: 3, total: 121 }, { tipo: 8, total: 100 }])).toBe(989);
    expect(sumarIVA([{ tipo: 1, iva: 210 }, { tipo: 3, iva: 21 }, { tipo: 11, iva: null }])).toBe(189);
  });
  it("suma las compras por el total de la factura y cuenta las que no tienen", () => {
    expect(
      sumarCompras([
        { total: 900, total_factura: 1210, iva: 210, comprobante: "factura_a" },
        { total: 500, total_factura: null, iva: null, comprobante: null },
        { total: 100, total_factura: null, iva: null, comprobante: "remito" },
      ]),
    ).toEqual({ cantidad: 3, total: 1810, iva: 210, sinFactura: 2 });
  });
});
