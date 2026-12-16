import { describe, expect, it } from "vitest";
import { buscarPorCodigo, enAlcance, filasConteo, resumenConteo, SIN_UBICACION, sinContar, TODO, type ProductoConteo } from "./conteo";

const p = (id: number, x: Partial<ProductoConteo> = {}): ProductoConteo => ({ id, nombre: `P${id}`, codigo: null, stock: 5, exacto: true, ubicacion: null, texto: `P${id}`, ...x });

describe("buscar por código", () => {
  const lista = [p(1, { codigo: "7790001000012" }), p(2, { codigo: "012345678905" }), p(3, { codigo: "abc-1" })];
  it("encuentra el código exacto, sin espacios ni mayúsculas", () => {
    expect(buscarPorCodigo(lista, " 7790001000012 ")?.id).toBe(1);
    expect(buscarPorCodigo(lista, "ABC-1")?.id).toBe(3);
  });
  it("el mismo producto en EAN-13 y UPC-12 (un 0 adelante)", () => {
    expect(buscarPorCodigo(lista, "0012345678905")?.id).toBe(2);
  });
  it("si no está, null", () => {
    expect(buscarPorCodigo(lista, "999")).toBeNull();
    expect(buscarPorCodigo(lista, "")).toBeNull();
  });
});

describe("qué se cuenta", () => {
  it("todo, una ubicación o lo que no tiene ubicación", () => {
    expect(enAlcance(p(1, { ubicacion: "Estante 3" }), TODO)).toBe(true);
    expect(enAlcance(p(1, { ubicacion: "Estante 3" }), "Estante 3")).toBe(true);
    expect(enAlcance(p(1, { ubicacion: "Estante 3" }), SIN_UBICACION)).toBe(false);
    expect(enAlcance(p(1, { ubicacion: " " }), SIN_UBICACION)).toBe(true);
  });
});

describe("filas y resumen", () => {
  const lista = [p(1, { stock: 5 }), p(2, { stock: 3 }), p(3, { exacto: false, stock: null }), p(4, { stock: 2, ubicacion: "Depósito" }), p(5, { stock: 0 })];
  it("compara lo contado con el sistema", () => {
    const filas = filasConteo(lista, { 1: 5, 2: 1, 3: 4 }, TODO, false);
    expect(filas.map((f) => [f.producto.id, f.diferencia])).toEqual([
      [1, 0],
      [2, -2],
      [3, null],
    ]);
    expect(resumenConteo(filas)).toEqual({ iguales: 1, sobran: 0, faltan: 1, sinCantidad: 1, cambian: 2 });
  });
  it("lo no contado queda en 0 solo dentro de la parte elegida", () => {
    const todo = filasConteo(lista, { 1: 6 }, TODO, true);
    expect(todo.map((f) => [f.producto.id, f.contado])).toEqual([
      [1, 6],
      [2, 0],
      [4, 0],
    ]);
    const deposito = filasConteo(lista, { 1: 6 }, "Depósito", true);
    expect(deposito.map((f) => f.producto.id)).toEqual([1, 4]);
  });
  it("lista lo que falta contar", () => {
    expect(sinContar(lista, { 1: 1 }, TODO).map((x) => x.id)).toEqual([2, 3, 4, 5]);
    expect(sinContar(lista, {}, "Depósito").map((x) => x.id)).toEqual([4]);
  });
});
