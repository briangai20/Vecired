import { describe, expect, it } from "vitest";
import { planRepetir } from "./repetir";

const hoy = {
  1: { nombre: "Hilo", precio: 500, sePuede: true, maximo: 10 },
  2: { nombre: "Agujas", precio: 900, sePuede: true, maximo: 2 },
  3: { nombre: "Tela", precio: 100, sePuede: false, maximo: 1 },
};
const item = (id: number | null, nombre: string, cantidad: number) => ({ id, nombre, cantidad, foto: null });

describe("reservar de nuevo", () => {
  it("usa el nombre y el precio de hoy", () => {
    expect(planRepetir([item(1, "Hilo viejo", 3)], hoy)).toEqual({ van: [{ id: 1, nombre: "Hilo", precio: 500, foto: null, cantidad: 3, maximo: 10 }], faltan: [], menos: [] });
  });
  it("baja la cantidad si no alcanza el stock y lo avisa", () => {
    const r = planRepetir([item(2, "Agujas", 5)], hoy);
    expect(r.van[0].cantidad).toBe(2);
    expect(r.menos.map((m) => m.nombre)).toEqual(["Agujas"]);
  });
  it("deja afuera lo agotado, lo oculto y lo borrado", () => {
    const r = planRepetir([item(3, "Tela", 1), item(9, "Oculto", 1), item(null, "Borrado", 1), item(1, "Hilo", 1)], hoy);
    expect(r.faltan).toEqual(["Tela", "Oculto", "Borrado"]);
    expect(r.van.map((v) => v.id)).toEqual([1]);
  });
  it("junta el mismo producto repetido", () => {
    expect(planRepetir([item(1, "Hilo", 2), item(1, "Hilo", 3)], hoy).van.map((v) => v.cantidad)).toEqual([5]);
  });
});
