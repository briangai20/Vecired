import { describe, expect, it } from "vitest";
import { cuandoPedido, leerPedido, pedidoVigente } from "./pedidos";

const ahora = new Date("2026-12-07T18:00:00Z"); // 15:00 en Argentina
const pedido = { en: "2026-12-07T13:30:00Z", items: { 5: 6 } };

describe("pedidos anotados", () => {
  it("lee lo guardado y descarta lo roto", () => {
    expect(leerPedido(JSON.stringify(pedido))).toEqual(pedido);
    expect(leerPedido("no es json")).toBeNull();
    expect(leerPedido(JSON.stringify({ en: 3 }))).toBeNull();
    expect(leerPedido(null)).toBeNull();
  });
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
