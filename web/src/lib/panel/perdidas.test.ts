import { describe, expect, it } from "vitest";
import { resumenPerdidas, valorPerdida, variacion, type Perdida } from "./perdidas";

const p = (x: Partial<Perdida>): Perdida => ({ producto: "Taza", productoId: 1, cantidad: 1, tipo: "rotura", costo: 100, precio: 180, ...x });

describe("pérdidas", () => {
  it("vale a costo; sin costo, a precio de venta", () => {
    expect(valorPerdida(p({ cantidad: 3 }))).toBe(300);
    expect(valorPerdida(p({ cantidad: 2, costo: null }))).toBe(360);
    expect(valorPerdida(p({ costo: null, precio: null }))).toBe(0);
  });
  it("resumen del mes por tipo y por producto", () => {
    const r = resumenPerdidas([
      p({ cantidad: 2 }),
      p({ producto: "Plato", productoId: 2, tipo: "robo", cantidad: 1, costo: 500 }),
      p({ tipo: "vencido", cantidad: 1, costo: null }),
    ]);
    expect(r.total).toBe(200 + 500 + 180);
    expect(r.unidades).toBe(4);
    expect(r.sinCosto).toBe(1);
    expect(r.porTipo.map((t) => [t.tipo, t.valor])).toEqual([
      ["robo", 500],
      ["rotura", 200],
      ["vencido", 180],
    ]);
    expect(r.masPerdidos[0]).toEqual({ producto: "Plato", unidades: 1, cuanto: "1 unidad", valor: 500 });
    expect(r.masPerdidos[1]).toEqual({ producto: "Taza", unidades: 3, cuanto: "3 unidades", valor: 380 });
  });
  it("vacío", () => {
    expect(resumenPerdidas([])).toMatchObject({ total: 0, unidades: 0, porTipo: [], masPerdidos: [] });
  });
  it("comparación con el mes anterior", () => {
    expect(variacion(140, 100)).toBe("+40 %");
    expect(variacion(90, 100)).toBe("−10 %");
    expect(variacion(100, 100)).toBe("igual");
    expect(variacion(100, 0)).toBeNull();
  });
});
