import { describe, expect, it } from "vitest";
import { leerOrden, ordenarCatalogo } from "./orden-catalogo";

const items = [
  { id: "a", precio: 500, hay: true },
  { id: "b", precio: null, hay: true },
  { id: "c", precio: 100, hay: false },
  { id: "d", precio: 900, hay: true },
  { id: "e", precio: 100, hay: true },
];
const ids = (...x: Parameters<typeof ordenarCatalogo<(typeof items)[number]>>) => ordenarCatalogo(...x).map((i) => i.id).join("");

describe("orden del catálogo de un comercio", () => {
  it("por nombre queda como viene", () => expect(ids(items, "nombre", false)).toBe("abcde"));
  it("por precio, lo que no tiene precio va al final", () => {
    expect(ids(items, "precio", false)).toBe("ceadb");
    expect(ids(items, "precio_mayor", false)).toBe("daceb");
  });
  it("solo con stock, y no cambia la lista original", () => {
    expect(ids(items, "precio", true)).toBe("eadb");
    expect(items.map((i) => i.id).join("")).toBe("abcde");
  });
  it("lee el orden de la dirección sin confiar", () => {
    expect(leerOrden("precio_mayor")).toBe("precio_mayor");
    for (const v of ["valorados", undefined, ["precio"], "constructor"]) expect(leerOrden(v)).toBe("nombre");
  });
});
