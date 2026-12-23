import { describe, expect, it } from "vitest";
import { aplicarPromos, hoyEnArgentina, resumenPromo, textoCantidad, type Promo } from "./promos-mostrador";

const base: Omit<Promo, "id" | "nombre" | "tipo"> = {
  producto: null,
  modo: null,
  lleva: null,
  paga: null,
  porcentaje: null,
  precio: null,
  items: [],
  medios: [],
  dias: [],
  minimo: 0,
  hasta: null,
};
const promos: Promo[] = [
  { ...base, id: 1, nombre: "2x1 agujas", tipo: "cantidad", producto: 7, modo: "nxm", lleva: 2, paga: 1 },
  { ...base, id: 2, nombre: "2da al 50 agujas", tipo: "cantidad", producto: 7, modo: "segunda", porcentaje: 50 },
  { ...base, id: 3, nombre: "Hilo + botones", tipo: "combo", precio: 1800, items: [{ producto: 4, cantidad: 1 }, { producto: 5, cantidad: 1 }] },
  { ...base, id: 4, nombre: "10 % en efectivo", tipo: "descuento", porcentaje: 10, medios: ["efectivo"], minimo: 1000 },
  { ...base, id: 5, nombre: "Martes 20 %", tipo: "descuento", porcentaje: 20, dias: [2] },
];
const venta = [
  { producto: 7, cantidad: 3, precio: 600 },
  { producto: 4, cantidad: 2, precio: 1300 },
  { producto: 5, cantidad: 1, precio: 850 },
  { producto: 6, cantidad: 1, precio: 850 },
];
const lunes = { medio: "efectivo", dia: 1, hoy: "2026-12-21" };

describe("promos del mostrador", () => {
  it("da lo mismo que la base (probado en supabase/56_promos.sql)", () => {
    const r = aplicarPromos(venta, promos, lunes);
    expect(r.descuento).toBe(1465);
    expect(r.lineas.map((l) => l.descuento)).toEqual([720, 450.45, 209.54, 85.01]);
    expect(r.lineas[1].etiquetas).toEqual(["Hilo + botones", "10 % en efectivo"]);
    expect(r.aplicadas).toEqual([
      { nombre: "2x1 agujas", descuento: 600 },
      { nombre: "Hilo + botones", descuento: 350 },
      { nombre: "10 % en efectivo", descuento: 515 },
    ]);
  });

  it("respeta el medio de pago, el día, el mínimo y la fecha de fin", () => {
    expect(aplicarPromos(venta, promos, { ...lunes, medio: "debito" }).aplicadas.map((a) => a.nombre)).toEqual(["2x1 agujas", "Hilo + botones"]);
    expect(aplicarPromos(venta, promos, { ...lunes, medio: "debito", dia: 2 }).aplicadas.at(-1)).toEqual({ nombre: "Martes 20 %", descuento: 1030 });
    expect(aplicarPromos([{ producto: 6, cantidad: 1, precio: 850 }], promos, lunes).descuento).toBe(0);
    const vencida = [{ ...promos[0], hasta: "2026-12-20" }];
    expect(aplicarPromos(venta, vencida, lunes).descuento).toBe(0);
  });

  it("arma el combo tantas veces como alcance y no lo arma si falta un producto", () => {
    const r = aplicarPromos([{ producto: 4, cantidad: 3, precio: 1300 }, { producto: 5, cantidad: 2, precio: 850 }], [promos[2]], lunes);
    expect(r.descuento).toBe(700);
    expect(aplicarPromos([{ producto: 4, cantidad: 3, precio: 1300 }], [promos[2]], lunes).descuento).toBe(0);
  });

  it("no toca los renglones sueltos ni los de precio cero", () => {
    const r = aplicarPromos([{ producto: null, cantidad: 2, precio: 500 }, { producto: 7, cantidad: 2, precio: 0 }], promos.slice(0, 2), lunes);
    expect(r.descuento).toBe(0);
  });

  it("escribe las promos", () => {
    expect(textoCantidad({ modo: "nxm", lleva: 3, paga: 2, porcentaje: null })).toBe("3x2");
    expect(textoCantidad({ modo: "segunda", lleva: null, paga: null, porcentaje: 100 })).toBe("2da gratis");
    const nombres = (id: number) => ({ 4: "Hilo", 5: "Botones", 7: "Agujas" })[id] ?? "?";
    expect(resumenPromo(promos[2], nombres, {})).toBe("1 × Hilo + 1 × Botones a $ 1.800");
    expect(resumenPromo(promos[3], nombres, { efectivo: "Efectivo" })).toBe("10 % menos pagando con Efectivo en compras desde $ 1.000");
    expect(resumenPromo(promos[4], nombres, {})).toBe("20 % menos · Mar");
    expect(hoyEnArgentina(new Date("2026-12-22T02:00:00Z"))).toEqual({ hoy: "2026-12-21", dia: 1 });
  });

  it("por peso da lo mismo que la base", () => {
    const diez: Promo = { ...base, id: 90, nombre: "10 %", tipo: "cantidad", producto: 1, modo: "porcentaje", porcentaje: 10 };
    // 0,333 kg a $ 12.345: 4.110,89 − 411,08 = 3.699,81 (probado contra registrar_venta)
    const r = aplicarPromos([{ producto: 1, cantidad: 0.333, precio: 12345 }], [diez], { medio: "efectivo", dia: 1, hoy: "2026-12-21" });
    expect(r.descuento).toBe(411.08);
    const general: Promo = { ...base, id: 91, nombre: "General", tipo: "descuento", porcentaje: 100 };
    expect(aplicarPromos([{ producto: 1, cantidad: 0.333, precio: 12345 }], [general], { medio: "efectivo", dia: 1, hoy: "2026-12-21" }).descuento).toBe(4110.89);
  });
});
