import { describe, expect, it } from "vitest";
import { esFactura, esNotaCredito, FACTURA_DE, letraDe, letraPara, NOTA_DE } from "./tipos";

describe("letras de las facturas", () => {
  it("monotributistas y exentos hacen siempre C", () => {
    for (const r of ["consumidorFinal", "responsableInscripto", "monotributo", "exento"] as const) {
      expect(letraPara("monotributo", r)).toBe("C");
      expect(letraPara("exento", r)).toBe("C");
    }
  });
  it("un responsable inscripto hace A a inscriptos y monotributistas, B al resto", () => {
    expect(letraPara("responsable_inscripto", "responsableInscripto")).toBe("A");
    expect(letraPara("responsable_inscripto", "monotributo")).toBe("A");
    expect(letraPara("responsable_inscripto", "consumidorFinal")).toBe("B");
    expect(letraPara("responsable_inscripto", "exento")).toBe("B");
  });
  it("la nota de crédito lleva la letra de su factura", () => {
    for (const l of ["A", "B", "C"] as const) {
      expect(letraDe(FACTURA_DE[l])).toBe(l);
      expect(letraDe(NOTA_DE[l])).toBe(l);
      expect(esFactura(FACTURA_DE[l])).toBe(true);
      expect(esNotaCredito(FACTURA_DE[l])).toBe(false);
      expect(esNotaCredito(NOTA_DE[l])).toBe(true);
    }
  });
});
