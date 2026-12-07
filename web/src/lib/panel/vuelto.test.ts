import { describe, expect, it } from "vitest";
import { calcularVuelto, pagosSugeridos } from "./vuelto";

describe("vuelto", () => {
  it("sugiere billetes redondos por encima del total", () => {
    expect(pagosSugeridos(1700)).toEqual([2000, 10000, 20000]);
    expect(pagosSugeridos(850)).toEqual([1000, 2000, 10000, 20000]);
    expect(pagosSugeridos(12500)).toEqual([13000, 14000, 20000]);
  });
  it("si el total ya es redondo no lo repite", () => {
    expect(pagosSugeridos(2000)).toEqual([10000, 20000]);
    expect(pagosSugeridos(0)).toEqual([]);
  });
  it("calcula el vuelto solo si alcanza", () => {
    expect(calcularVuelto(1700, 2000)).toBe(300);
    expect(calcularVuelto(1700, 1700)).toBe(0);
    expect(calcularVuelto(1700, 1500)).toBeNull();
    expect(calcularVuelto(1700, 0)).toBeNull();
    expect(calcularVuelto(99.5, 100)).toBe(0.5);
  });
});
