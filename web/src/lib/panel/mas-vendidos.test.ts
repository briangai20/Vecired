import { describe, expect, it } from "vitest";
import { masVendidos } from "./mas-vendidos";

const venta = (...ids: (number | null)[]) => ({ venta_items: ids.map((producto_id) => ({ producto_id })) });
const todos = new Set([1, 2, 3, 4]);

describe("lo más vendido", () => {
  it("ordena por en cuántas ventas estuvo, sin contar dos veces la misma venta", () => {
    expect(masVendidos([venta(1, 2), venta(2), venta(2, 1), venta(3, 3, 3), venta(3)], todos)).toEqual([2, 1, 3]);
  });
  it("deja afuera lo vendido una sola vez, los ítems sueltos y lo que ya no existe", () => {
    expect(masVendidos([venta(1, null, 9), venta(null, 9), venta(2), venta(2)], todos)).toEqual([2]);
  });
  it("respeta el tope y anda sin ventas", () => {
    expect(masVendidos([venta(1, 2, 3), venta(1, 2, 3)], todos, 2)).toEqual([1, 2]);
    expect(masVendidos([{ venta_items: null }], todos)).toEqual([]);
  });
});
