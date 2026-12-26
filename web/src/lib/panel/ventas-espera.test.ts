import { describe, expect, it } from "vitest";
import { limpiarEspera } from "./ventas-espera";

const ahora = new Date("2026-12-26T18:00:00Z").getTime();
const venta = (id: string, desde: string) => ({ id, comercio: 3, desde, lineas: [{ producto: 4, nombre: "Hilo", cantidad: 1, precio: 1300 }], total: 1300, cliente: null, clienteNombre: null, lista: null });

describe("ventas en espera", () => {
  it("guarda las de hoy y olvida las de otro día", () => {
    const t = JSON.stringify([venta("a", "2026-12-26T17:00:00Z"), venta("b", "2026-12-25T18:00:00Z")]);
    expect(limpiarEspera(t, ahora).map((v) => v.id)).toEqual(["a"]);
  });
  it("no se rompe con algo mal guardado", () => {
    for (const t of [null, "", "{", "5", "{}", '[null,1,{"id":"x"}]', JSON.stringify([{ ...venta("a", "2026-12-26T17:00:00Z"), lineas: [] }])]) expect(limpiarEspera(t, ahora)).toEqual([]);
    expect(limpiarEspera(JSON.stringify([venta("a", "no es fecha")]), ahora)).toEqual([]);
  });
});
