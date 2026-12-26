import { describe, expect, it } from "vitest";
import { buscarClientes } from "./buscar-clientes";

const lista = [
  { nombre: "María Gómez", telefono: "11 5555-1234" },
  { nombre: "Juan Perez", telefono: null },
  { nombre: "Luis González", telefono: "3489 44-0011" },
];
const nombres = (q: string) => buscarClientes(lista, q).lista.map((c) => c.nombre);

describe("buscar clientes", () => {
  it("no importan los acentos ni el orden", () => {
    expect(nombres("Pérez")).toEqual(["Juan Perez"]);
    expect(nombres("gomez maria")).toEqual(["María Gómez"]);
    expect(buscarClientes(lista, "Pérez").aprox).toBe(false);
  });
  it("entiende errores y avisa que no es exacto", () => {
    expect(nombres("Gonsales")).toEqual(["Luis González"]);
    expect(buscarClientes(lista, "Gonsales").aprox).toBe(true);
    expect(nombres("Rodríguez")).toEqual([]);
  });
  it("encuentra el teléfono escrito de cualquier forma, sin corregirlo", () => {
    expect(nombres("1155551234")).toEqual(["María Gómez"]);
    expect(nombres("011 5555-1234")).toEqual(["María Gómez"]);
    expect(nombres("5555")).toEqual(["María Gómez"]);
    expect(nombres("1155551235")).toEqual([]);
  });
});
