import { describe, expect, it } from "vitest";
import { planReposicion, textoDura, textoRitmo, visitas } from "./reposicion";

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
