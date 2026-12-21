import { describe, expect, it } from "vitest";
import { claveProducto, faltaStock, stockPorLocal, sumarAlPase, totalesLocales } from "./sucursales";

describe("sucursales", () => {
  it("totales de todos los locales", () => {
    const t = totalesLocales([
      { id: 1, nombre: "Centro", ventasHoy: 1000, ventasMes: 30000, mercaderia: 50000, bajoMinimo: 2, reservas: 1 },
      { id: 2, nombre: "Barrio", ventasHoy: 500, ventasMes: 10000, mercaderia: 20000, bajoMinimo: 0, reservas: 3 },
    ]);
    expect(t).toMatchObject({ ventasHoy: 1500, ventasMes: 40000, mercaderia: 70000, bajoMinimo: 2, reservas: 4 });
    expect(t.parte.get(1)).toBe(75);
    expect(totalesLocales([]).parte.size).toBe(0);
  });
  it("el mismo producto: por código o por nombre, medida y color", () => {
    expect(claveProducto({ nombre: "Hilo", codigo: " 779 ", medida: null, color: null })).toBe("c:779");
    expect(claveProducto({ nombre: " Hilo ", codigo: "", medida: "100 m", color: "Negro" })).toBe(claveProducto({ nombre: "hilo", codigo: null, medida: "100 M", color: "negro" }));
  });
  it("stock de cada local", () => {
    const r = stockPorLocal(
      [
        { id: 1, comercio_id: 1, nombre: "Hilo", codigo: "779", medida: null, color: null, stock: 4, modo: "exacto" },
        { id: 2, comercio_id: 2, nombre: "Hilo negro", codigo: "779", medida: null, color: null, stock: 6, modo: "exacto" },
        { id: 3, comercio_id: 1, nombre: "Botón", codigo: null, medida: "15 mm", color: null, stock: null, modo: "semaforo" },
      ],
      [{ id: 1 }, { id: 2 }, { id: 3 }],
    );
    expect(r).toEqual([
      { nombre: "Botón · 15 mm", total: 0, locales: [{ id: 1, stock: null }, { id: 2, stock: undefined }, { id: 3, stock: undefined }] },
      { nombre: "Hilo", total: 10, locales: [{ id: 1, stock: 4 }, { id: 2, stock: 6 }, { id: 3, stock: undefined }] },
    ]);
  });
  it("lista del pase", () => {
    let l = sumarAlPase([], { producto: 1, nombre: "Hilo", cantidad: 2, stock: 4 });
    l = sumarAlPase(l, { producto: 2, nombre: "Cierre", cantidad: 1, stock: null });
    l = sumarAlPase(l, { producto: 1, nombre: "Hilo", cantidad: 3, stock: 4 });
    expect(l.map((x) => [x.producto, x.cantidad])).toEqual([
      [1, 5],
      [2, 1],
    ]);
    expect(faltaStock(l[0])).toBe(true);
    expect(faltaStock(l[1])).toBe(false);
  });
});
