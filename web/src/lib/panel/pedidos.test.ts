import { describe, expect, it } from "vitest";
import { compararPedido, costoPedido, cuandoPedido, pedidoVigente, textoDiferencia } from "./pedidos";

const ahora = new Date("2026-12-07T18:00:00Z"); // 15:00 en Argentina
const pedido = { en: "2026-12-07T13:30:00Z", items: { 5: 6 } };

describe("pedidos anotados", () => {
  it("se va cuando se carga una compra después de pedir", () => {
    expect(pedidoVigente(pedido, null, ahora)).toEqual(pedido);
    expect(pedidoVigente(pedido, "2026-12-01T10:00:00Z", ahora)).toEqual(pedido);
    expect(pedidoVigente(pedido, "2026-12-07T16:00:00Z", ahora)).toBeNull();
  });
  it("se va sola a las tres semanas", () => {
    expect(pedidoVigente(pedido, null, new Date("2026-12-29T13:30:00Z"))).toBeNull();
  });
  it("dice cuándo se pidió", () => {
    expect(cuandoPedido(pedido.en, ahora)).toBe("hoy a las 10:30");
    expect(cuandoPedido("2026-12-06T21:05:00Z", ahora)).toBe("ayer a las 18:05");
    expect(cuandoPedido("2026-12-03T21:00:00Z", ahora)).toBe("el 3/12 a las 18:00");
  });
});

describe("lo que llegó contra lo pedido", () => {
  const pedido = [
    { id: 1, nombre: "Hilo", n: 6 },
    { id: 2, nombre: "Agujas", n: 10 },
    { id: 3, nombre: "Cierre", n: 2 },
    { id: 4, nombre: "Cinta", n: 5 },
  ];
  it("separa lo que faltó, lo que vino de menos, de más y fuera del pedido", () => {
    const r = compararPedido(pedido, [
      { producto_id: 1, nombre: "Hilo", cantidad: 4 },
      { producto_id: 2, nombre: "Agujas", cantidad: 12 },
      { producto_id: 4, nombre: "Cinta", cantidad: 3 },
      { producto_id: 4, nombre: "Cinta", cantidad: 2 },
      { producto_id: 9, nombre: "Botones", cantidad: 1 },
      { producto_id: null, nombre: "Flete", cantidad: 1 },
    ]);
    expect(r.faltan.map((d) => d.nombre)).toEqual(["Cierre"]);
    expect(r.menos).toEqual([{ id: 1, nombre: "Hilo", pedido: 6, llego: 4 }]);
    expect(r.mas).toEqual([{ id: 2, nombre: "Agujas", pedido: 10, llego: 12 }]);
    expect(r.fuera).toEqual([{ id: 9, nombre: "Botones", pedido: 0, llego: 1 }]);
    expect(r.completo).toBe(false);
    expect(textoDiferencia(r.menos[0])).toBe("Hilo: pediste 6, llegaron 4");
    expect(textoDiferencia(r.faltan[0])).toBe("Cierre: pediste 2, no llegó");
  });
  it("completo cuando llegó todo (aunque venga de más)", () => {
    const r = compararPedido(pedido.slice(0, 2), [
      { producto_id: 1, nombre: "Hilo", cantidad: 6 },
      { producto_id: 2, nombre: "Agujas", cantidad: 11 },
    ]);
    expect(r.completo).toBe(true);
  });
  it("por peso compara con decimales", () => {
    const r = compararPedido([{ id: 1, nombre: "Queso", n: 1.5, unidad: "kg" }, { id: 2, nombre: "Salame", n: 1, unidad: "kg" }], [
      { producto_id: 1, nombre: "Queso", cantidad: 1.1, unidad: "kg" },
      { producto_id: 1, nombre: "Queso", cantidad: 0.2, unidad: "kg" },
      { producto_id: 2, nombre: "Salame", cantidad: 1, unidad: "kg" },
    ]);
    expect(r.completo).toBe(false);
    expect(textoDiferencia(r.menos[0])).toContain("pediste 1,5 kg, llegaron 1,3 kg");
    expect(r.menos).toHaveLength(1);
  });
  it("estima el costo con el último precio", () => {
    expect(costoPedido([{ n: 3, costo: 400 }, { n: 2, costo: 0.5 }, { n: 1, costo: null }])).toEqual({ total: 1201, sinPrecio: 1 });
  });
});
