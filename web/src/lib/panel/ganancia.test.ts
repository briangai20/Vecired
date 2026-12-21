import { describe, expect, it } from "vitest";
import { gananciaPorProducto, ordenar, resumenGanancia, type ProductoGanancia } from "./ganancia";

const p = (id: number, x: Partial<ProductoGanancia> = {}): ProductoGanancia => ({ id, nombre: `P${id}`, precio: 200, costo: 100, stock: 10, exacto: true, ...x });

describe("ganancia por producto", () => {
  const productos = [p(1), p(2, { costo: null }), p(3, { precio: 110 }), p(4, { stock: 50 })];
  const ventas = [
    { productoId: 1, nombre: "P1", unidades: 40, vendido: 8000 },
    { productoId: 2, nombre: "P2", unidades: 5, vendido: 1000 },
    { productoId: 3, nombre: "P3", unidades: 3, vendido: 330 },
    { productoId: null, nombre: "Bolsa", unidades: 2, vendido: 100 },
  ];
  const filas = gananciaPorProducto(productos, ventas, 30);
  const f = (id: number) => filas.find((x) => x.id === id)!;

  it("ganancia, margen y días de stock", () => {
    expect(f(1)).toMatchObject({ ganancia: 4000, margen: 50, margenHoy: 50, diasStock: 8, enStock: 1000 });
    expect(f(2)).toMatchObject({ ganancia: null, margen: null, enStock: null, diasStock: 60 });
    expect(f(3)).toMatchObject({ ganancia: 30, margenHoy: 9.1 });
    expect(f(4)).toMatchObject({ unidades: 0, diasStock: null, enStock: 5000, clase: "-" });
    expect(filas.find((x) => x.nombre === "Bolsa")).toMatchObject({ id: null, vendido: 100, ganancia: null });
  });
  it("clases A, B y C por lo vendido", () => {
    expect(f(1).clase).toBe("A"); // el 84 % de la venta
    expect(f(2).clase).toBe("B");
    expect(f(3).clase).toBe("C");
  });
  it("resumen", () => {
    const r = resumenGanancia(filas);
    expect(r.vendido).toBe(9430);
    expect(r.ganancia).toBe(4030);
    expect(r.vendidoSinCosto).toBe(1100);
    expect(r.clases).toEqual({ A: 1, B: 1, C: 2 });
    expect(r.enStock).toBe(1000 + 1000 + 5000);
    expect(r.margenBajo.map((x) => x.id)).toEqual([3]);
    expect(r.sobrestock.map((x) => x.id)).toEqual([4, 3]);
  });
  it("orden", () => {
    expect(ordenar(filas, "ganancia")[0].id).toBe(1);
    expect(ordenar(filas, "margen")[0].id).toBe(3);
    expect(ordenar(filas, "stock")[0].id).toBe(4);
  });
  it("sin ventas", () => {
    const r = resumenGanancia(gananciaPorProducto([p(1)], [], 30));
    expect(r).toMatchObject({ vendido: 0, ganancia: 0, margen: null, partA: null, enStock: 1000 });
  });
});
