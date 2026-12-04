import { describe, expect, it } from "vitest";
import { plata, totalReserva } from "./formato";

describe("plata", () => {
  it("redondea a pesos y separa los miles", () => {
    expect(plata(15000)).toBe("$ 15.000");
    expect(plata(1234567.6)).toBe("$ 1.234.568");
    expect(plata(0)).toBe("$ 0");
  });
  it("sin precio dice a consultar", () => {
    expect(plata(null)).toBe("A consultar");
  });
});

describe("totalReserva", () => {
  it("precio por cantidad menos el descuento de la promo", () => {
    expect(totalReserva({ precio_unitario: 1000, cantidad: 2, descuento: 1000 })).toBe(1000);
    expect(totalReserva({ precio_unitario: 1000, cantidad: 3 })).toBe(3000);
  });
  it("nunca negativo y null si no tiene precio", () => {
    expect(totalReserva({ precio_unitario: 100, cantidad: 1, descuento: 500 })).toBe(0);
    expect(totalReserva({ precio_unitario: null, cantidad: 1 })).toBeNull();
  });
});
