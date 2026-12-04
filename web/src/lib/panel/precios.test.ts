import { describe, expect, it } from "vitest";
import { precioNuevo } from "./precios";

describe("precioNuevo", () => {
  it("sube el porcentaje sin errores de coma (1000 + 10% = 1100, no 1101)", () => {
    expect(precioNuevo(1000, 10, 1)).toBe(1100);
    expect(precioNuevo(1000, 10, 10)).toBe(1100);
  });
  it("si sube, redondea para arriba", () => {
    expect(precioNuevo(999, 10, 10)).toBe(1100);
    expect(precioNuevo(1234, 5, 100)).toBe(1300);
    expect(precioNuevo(1150, 10, 50)).toBe(1300);
  });
  it("si baja, redondea al más cercano", () => {
    expect(precioNuevo(1000, -15, 10)).toBe(850);
    expect(precioNuevo(1234, -10, 50)).toBe(1100);
  });
  it("nunca da negativo", () => {
    expect(precioNuevo(10, -200, 1)).toBe(0);
  });
  it("redondea bien precios con centavos", () => {
    expect(precioNuevo(19.99, 10, 1)).toBe(22);
    expect(precioNuevo(0.7, 10, 1)).toBe(1);
  });
});
