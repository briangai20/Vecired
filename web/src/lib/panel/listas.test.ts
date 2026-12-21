import { describe, expect, it } from "vitest";
import { leerPrecio, precioEnLista, textoAjuste } from "./listas";

describe("precioEnLista", () => {
  it("sin lista, el precio normal", () => {
    expect(precioEnLista(1000, null)).toBe(1000);
    expect(precioEnLista(null, { ajuste: -10, redondeo: 0 })).toBeNull();
  });
  it("aplica el ajuste", () => {
    expect(precioEnLista(1000, { ajuste: -15, redondeo: 0 })).toBe(850);
    expect(precioEnLista(1000, { ajuste: 20, redondeo: 0 })).toBe(1200);
    expect(precioEnLista(333.33, { ajuste: -15, redondeo: 0 })).toBe(283.33);
  });
  it("redondea", () => {
    expect(precioEnLista(1234, { ajuste: -15, redondeo: 10 })).toBe(1050);
    expect(precioEnLista(1234, { ajuste: -15, redondeo: 100 })).toBe(1000);
    expect(precioEnLista(1234, { ajuste: -15, redondeo: 1 })).toBe(1049);
  });
  it("el precio fijo gana", () => {
    expect(precioEnLista(1000, { ajuste: -15, redondeo: 10 }, 777)).toBe(777);
    expect(precioEnLista(null, { ajuste: -15, redondeo: 10 }, 500)).toBe(500);
  });
});

describe("textoAjuste", () => {
  it("dice cuánto", () => {
    expect(textoAjuste(0)).toBe("Precio normal");
    expect(textoAjuste(-15)).toBe("15 % menos");
    expect(textoAjuste(7.5)).toBe("7,5 % más");
  });
});

describe("leerPrecio", () => {
  it("entiende cómo se escribe acá", () => {
    expect(leerPrecio("")).toBeNull();
    expect(leerPrecio("1.234,50")).toBe(1234.5);
    expect(leerPrecio("1.234")).toBe(1234);
    expect(leerPrecio("12.5")).toBe(12.5);
    expect(leerPrecio("850")).toBe(850);
    expect(leerPrecio("283,33")).toBe(283.33);
  });
});
