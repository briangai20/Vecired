import { describe, expect, it } from "vitest";
import { buscarReservas, type ReservaVieja } from "./historial-reservas";

const r = (id: number, cliente: string, producto: string): ReservaVieja => ({ id, cliente, producto, cantidad: 1, estado: "retirada", total: 100, creada: "2026-12-26T12:00:00Z", nota: null });
const lista = [r(3, "María Gómez", "Hilo de coser negro"), r(2, "Juan Pérez", "Botones 15 mm"), r(1, "María Gómez", "Botones 20 mm")];
const ids = (q: string) => buscarReservas(lista, q).lista.map((x) => x.id);

describe("historial de reservas", () => {
  it("sin buscar, están todas en su orden", () => expect(ids("  ")).toEqual([3, 2, 1]));
  it("busca por cliente sin acentos y por producto", () => {
    expect(ids("gomez")).toEqual([3, 1]);
    expect(ids("botones")).toEqual([2, 1]);
  });
  it("cliente y producto juntos", () => expect(ids("maria botones")).toEqual([1]));
  it("entiende errores de tipeo", () => expect(ids("peres")).toEqual([2]));
});
