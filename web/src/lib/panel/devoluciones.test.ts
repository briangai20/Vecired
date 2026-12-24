import { describe, expect, it } from "vitest";
import { mediosDevolucion, quedanPorDevolver, textoDevolucion, totalADevolver } from "./devoluciones";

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
  it("por peso devuelve una parte", () => {
    const queso = [{ id: 9, cantidad: 0.5, precio_unitario: 12345, unidad: "kg" }];
    const quedan = quedanPorDevolver(queso, [{ venta_item_id: 9, cantidad: 0.265 }]);
    expect(quedan.get(9)).toBe(0.235);
    expect(totalADevolver(queso, { 9: 0.5 }, quedan)).toBe(2901.08);
  });

  it("lo fiado vuelve a la cuenta; sin cliente no hay cuenta; primero el medio con que pagó", () => {
    expect(mediosDevolucion({ medio_pago: "fiado", cliente: true })).toEqual(["cuenta"]);
    expect(mediosDevolucion({ medio_pago: "transferencia", cliente: false })).toEqual(["transferencia", "efectivo", "debito", "credito", "qr"]);
    expect(mediosDevolucion({ medio_pago: "efectivo", cliente: true }).at(-1)).toBe("cuenta");
  });
});

describe("devolver lo cobrado con Mercado Pago", () => {
  it("ofrece primero Mercado Pago (el medio de la venta) y no repite tarjeta ni QR", () => {
    expect(mediosDevolucion({ medio_pago: "credito", cliente: false, mp: true })).toEqual(["credito", "efectivo", "transferencia"]);
    expect(mediosDevolucion({ medio_pago: "qr", cliente: true, mp: true })).toEqual(["qr", "efectivo", "transferencia", "cuenta"]);
  });
  it("el mensaje dice cómo va la devolución", () => {
    const d = { comercio: "La Aguja", numero: 8, fecha: "23/12", medio: "credito", nombreMedio: "Crédito", items: [{ nombre: "Hilo", cantidad: 1, precio_unitario: 1300 }], total: 1300 };
    expect(textoDevolucion({ ...d, mp: "devuelta" })).toContain("Te lo devolvimos por Mercado Pago");
    expect(textoDevolucion({ ...d, mp: "pendiente" })).toContain("Te lo vamos a devolver");
    expect(textoDevolucion(d)).toContain("Te lo devolvimos en crédito.");
  });
});

describe("textoDevolucion", () => {
  const base = {
    comercio: "Mercería La Aguja",
    numero: 6,
    fecha: "05/12",
    items: [
      { nombre: "Botones", cantidad: 2, precio_unitario: 250 },
      { nombre: "Hilo", cantidad: 1, precio_unitario: "1200" },
    ],
    total: 1700,
  };
  it("arma el aviso con lo devuelto y cómo se devolvió la plata", () => {
    expect(textoDevolucion({ ...base, medio: "efectivo", nombreMedio: "Efectivo", motivo: "Fallado" })).toBe(
      [
        "*Mercería La Aguja*",
        "Devolución de la compra N.º 00006 · 05/12",
        "",
        "• 2 × Botones: $ 500",
        "• 1 × Hilo: $ 1.200",
        "",
        "Total devuelto: *$ 1.700*",
        "Te lo devolvimos en efectivo.",
        "Motivo: Fallado",
        "",
        "¡Gracias!",
      ].join("\n"),
    );
  });
  it("si fue a la cuenta dice que se descontó", () => {
    const t = textoDevolucion({ ...base, medio: "cuenta", nombreMedio: "cuenta" });
    expect(t).toContain("Se descontó de tu cuenta.");
    expect(t).not.toContain("Motivo");
  });
});
