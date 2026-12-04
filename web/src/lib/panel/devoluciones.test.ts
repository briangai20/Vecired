import { describe, expect, it } from "vitest";
import { mediosDevolucion, quedanPorDevolver, totalADevolver } from "./devoluciones";

const items = [
  { id: 1, cantidad: 3, precio_unitario: 100 },
  { id: 2, cantidad: 1, precio_unitario: "250.50" },
];

describe("devoluciones", () => {
  it("descuenta lo que ya se devolvió en devoluciones anteriores", () => {
    const q = quedanPorDevolver(items, [
      { venta_item_id: 1, cantidad: 1 },
      { venta_item_id: 1, cantidad: 1 },
      { venta_item_id: 2, cantidad: 1 },
    ]);
    expect([...q]).toEqual([
      [1, 1],
      [2, 0],
    ]);
  });

  it("suma la plata de lo elegido sin pasarse de lo que queda", () => {
    expect(totalADevolver(items, { 1: 2, 2: 1 })).toBe(450.5);
    expect(totalADevolver(items, { 1: 5 }, new Map([[1, 1]]))).toBe(100);
    expect(totalADevolver(items, { 1: -2, 2: 0.7 })).toBe(0);
  });

  it("lo fiado vuelve a la cuenta; sin cliente no hay cuenta; primero el medio con que pagó", () => {
    expect(mediosDevolucion({ medio_pago: "fiado", cliente: true })).toEqual(["cuenta"]);
    expect(mediosDevolucion({ medio_pago: "transferencia", cliente: false })).toEqual(["transferencia", "efectivo", "debito", "credito", "qr", "otro"]);
    expect(mediosDevolucion({ medio_pago: "efectivo", cliente: true }).at(-1)).toBe("cuenta");
  });
});
