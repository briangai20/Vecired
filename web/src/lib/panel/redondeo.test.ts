import { describe, expect, it } from "vitest";
import { redondeoDe } from "./redondeo";

describe("redondeo en efectivo", () => {
  it("baja al múltiplo elegido, nunca sube", () => {
    expect(redondeoDe(2901.08, 10)).toBe(1.08);
    expect(redondeoDe(2979.99, 50)).toBe(29.99);
    expect(redondeoDe(2979.99, 100)).toBe(79.99);
  });
  it("si ya es redondo no cambia", () => {
    expect(redondeoDe(3000, 100)).toBe(0);
    expect(redondeoDe(0.1 + 0.2 + 9.7, 10)).toBe(0);
  });
  it("una venta más chica que el paso no queda gratis", () => {
    expect(redondeoDe(80, 100)).toBe(0);
    expect(redondeoDe(100, 100)).toBe(0);
  });
  it("apagado no redondea", () => {
    expect(redondeoDe(2901.08, 0)).toBe(0);
  });
});
