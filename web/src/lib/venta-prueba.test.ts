import { describe, expect, it } from "vitest";
import { cobrarPrueba, sumarPrueba, totalPrueba, ventaPruebaNueva } from "./venta-prueba";

const conYerbaYAlfajores = () => sumarPrueba(sumarPrueba(ventaPruebaNueva(), 0, 1), 1, 2);

describe("venta de prueba", () => {
  it("en efectivo entra a la caja, baja el stock y da el vuelto", () => {
    const antes = conYerbaYAlfajores();
    expect(totalPrueba(antes)).toBe(7200);
    const v = cobrarPrueba(antes, "efectivo", 10000);
    expect([v.vendido - antes.vendido, v.efectivo - antes.efectivo, v.deben - antes.deben]).toEqual([7200, 7200, 0]);
    expect(v.stock[0].slice(0, 2)).toEqual([11, 22]);
    expect(v.resumen?.vuelto).toBe(2800);
    expect(v.venta).toEqual({});
  });

  it("fiado no suma efectivo y sí lo que deben", () => {
    const antes = conYerbaYAlfajores();
    const v = cobrarPrueba(antes, "fiado");
    expect([v.vendido - antes.vendido, v.efectivo - antes.efectivo, v.deben - antes.deben]).toEqual([7200, 0, 7200]);
    expect(v.cliente).toBe(antes.cliente + 7200);
  });

  it("con débito no cambia el efectivo ni la deuda", () => {
    const antes = conYerbaYAlfajores();
    const v = cobrarPrueba(antes, "debito");
    expect([v.efectivo, v.deben]).toEqual([antes.efectivo, antes.deben]);
  });

  it("no cobra vacía ni si la plata no alcanza", () => {
    const vacia = ventaPruebaNueva();
    expect(cobrarPrueba(vacia, "efectivo")).toBe(vacia);
    const v = conYerbaYAlfajores();
    expect(cobrarPrueba(v, "efectivo", 5000)).toBe(v);
  });

  it("no pasa del stock y avisa cuando hay que reponer", () => {
    let v = ventaPruebaNueva();
    for (let k = 0; k < 9; k++) v = sumarPrueba(v, 2, 1);
    expect(v.venta[2]).toBe(4);
    expect(cobrarPrueba(v, "qr").resumen?.bajas[0]).toEqual({ nombre: "Gaseosa cola 2 L", antes: 4, ahora: 0, reponer: true });
    expect(sumarPrueba(v, 2, -4).venta).toEqual({});
  });
});
