import { describe, expect, it } from "vitest";
import { deMas, planReposicion, sugerirNiveles, textoDura, textoRitmo, topeDe, visitas } from "./reposicion";

describe("visitas del proveedor", () => {
  it("pasa los lunes y jueves; hoy es martes", () => {
    expect(visitas([1, 4], 2)).toEqual({ proxima: 2, siguiente: 6, conDias: true });
  });
  it("pasa hoy (lunes): la siguiente es el jueves", () => {
    expect(visitas([1, 4], 1)).toEqual({ proxima: 0, siguiente: 3, conDias: true });
  });
  it("pasa una vez por semana y es hoy", () => {
    expect(visitas([5], 5)).toEqual({ proxima: 0, siguiente: 7, conDias: true });
  });
  it("sin días: una vez por semana", () => {
    expect(visitas([], 3)).toEqual({ proxima: 0, siguiente: 7, conDias: false });
  });
});

describe("cuánto pedir", () => {
  it("por peso: de a medio kilo y con decimales", () => {
    // 0,2 kg por día durante 7 días + 0,5 de mínimo − 0,4 que hay = 1,5
    expect(planReposicion({ stock: 0.4, minimo: 0.5, vendido30: 6, unidad: "kg" }, { siguiente: 7 }).sugerido).toBe(1.5);
    expect(planReposicion({ stock: 0.4, minimo: 0.5, vendido30: 0, unidad: "kg" }, { siguiente: 7 }).sugerido).toBe(1);
    expect(textoRitmo(1.24, "kg")).toBe("vendés 1,2 kg por día");
    expect(textoRitmo(0.02, "metro")).toBe("vendés 0,14 m por semana");
  });
  it("sin ventas: hasta el doble del mínimo, como antes", () => {
    expect(planReposicion({ stock: 2, minimo: 5, vendido30: 0 }, { siguiente: 7 })).toMatchObject({ sugerido: 8, seTermina: false, duraDias: null });
  });
  it("vende 2 por día, entrega en 7 días y mínimo 4: 14 + 4 - stock", () => {
    const p = planReposicion({ stock: 6, minimo: 4, vendido30: 60 }, { siguiente: 7 });
    expect(p).toMatchObject({ porDia: 2, duraDias: 3, cubrir: 7, sugerido: 12, seTermina: true });
  });
  it("con stock de sobra no se termina", () => {
    expect(planReposicion({ stock: 40, minimo: 4, vendido30: 60 }, { siguiente: 7 }).seTermina).toBe(false);
  });
  it("sin mínimo, deja dos días de venta de resto", () => {
    expect(planReposicion({ stock: 0, minimo: null, vendido30: 30 }, { siguiente: 3 })).toMatchObject({ sugerido: 5 });
  });
  it("stock negativo cuenta como cero", () => {
    expect(planReposicion({ stock: -3, minimo: 1, vendido30: 30 }, { siguiente: 2 }).sugerido).toBe(3);
  });
});

describe("stock máximo", () => {
  it("no sugiere pasar el máximo", () => {
    expect(planReposicion({ stock: 6, minimo: 4, maximo: 15, vendido30: 60 }, { siguiente: 7 })).toMatchObject({ sugerido: 9, seTermina: true, tope: 15, quedaCorto: false });
    expect(planReposicion({ stock: 6, minimo: 4, maximo: 100, vendido30: 60 }, { siguiente: 7 }).sugerido).toBe(12);
  });
  it("sin ventas, completa hasta el máximo", () => {
    expect(planReposicion({ stock: 2, minimo: 5, maximo: 20, vendido30: 0 }, { siguiente: 7 }).sugerido).toBe(18);
    expect(planReposicion({ stock: 0, minimo: null, maximo: 6, vendido30: 0 }, { siguiente: 7 }).sugerido).toBe(6);
  });
  it("por peso llega justo al máximo, aunque no sea medio kilo", () => {
    expect(planReposicion({ stock: 0.4, minimo: 0.5, maximo: 1.2, vendido30: 6, unidad: "kg" }, { siguiente: 7 }).sugerido).toBe(0.8);
  });
  it("en el máximo no hay nada para pedir, y avisa si queda corto", () => {
    expect(planReposicion({ stock: 10, minimo: 4, maximo: 10, vendido30: 60 }, { siguiente: 7 })).toMatchObject({ sugerido: 0, seTermina: false, quedaCorto: true });
  });
  it("un máximo que no supera al mínimo no se usa", () => {
    expect(topeDe(5, 5)).toBeNull();
    expect(topeDe(null, 0)).toBeNull();
    expect(planReposicion({ stock: 2, minimo: 5, maximo: 3, vendido30: 0 }, { siguiente: 7 }).sugerido).toBe(8);
  });
  it("lo que sobra", () => {
    expect(deMas(25, 5, 20)).toBe(5);
    expect(deMas(1.7, 0.5, 1.2)).toBe(0.5);
    expect(deMas(25, 5, null)).toBe(0);
  });
  it("niveles según las ventas", () => {
    expect(sugerirNiveles(60)).toEqual({ minimo: 14, maximo: 42 });
    expect(sugerirNiveles(1)).toEqual({ minimo: 1, maximo: 2 });
    expect(sugerirNiveles(6, "kg")).toEqual({ minimo: 1.5, maximo: 4.5 });
    expect(sugerirNiveles(0.3, "kg")).toEqual({ minimo: 0.5, maximo: 1 });
  });
});

describe("textos", () => {
  it("ritmo", () => {
    expect(textoRitmo(2)).toBe("vendés 2 por día");
    expect(textoRitmo(1.5)).toBe("vendés 1,5 por día");
    expect(textoRitmo(0.25)).toBe("vendés 1 cada 4 días");
  });
  it("cuánto dura", () => {
    expect(textoDura(0)).toBe("se termina hoy");
    expect(textoDura(5)).toBe("alcanza para 5 días");
    expect(textoDura(null)).toBeNull();
  });
});
