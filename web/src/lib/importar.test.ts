import { describe, expect, it } from "vitest";
import { detectarTabla, interpretarPlanilla, leerStock, leerUnidad } from "./importar";

describe("se vende por", () => {
  it("reconoce la columna y lee kilos con decimales", () => {
    const matriz = [
      ["Producto", "Unidad de medida", "Precio", "Stock", "Stock mínimo"],
      ["Queso cremoso", "KG", 12345, "12,5", 1.5],
      ["Cable 2,5 mm", "Por metro", 900, 80.25, ""],
      ["Yerba 1 kg", "UN", 4500, 6, 2],
    ];
    const tabla = detectarTabla(matriz)!;
    expect(tabla.mapa).toMatchObject({ unidad: 1, precio: 2, stock: 3, minimo: 4 });
    const { filas } = interpretarPlanilla(matriz, tabla);
    expect(filas.map((f) => [f.unidad, f.stock, f.minimo])).toEqual([
      ["kg", 12.5, 1.5],
      ["metro", 80.25, null],
      ["unidad", 6, 2],
    ]);
  });
  it("no confunde los miles con decimales", () => {
    expect(leerStock("1.500")).not.toMatchObject({ stock: 1.5 });
    expect(leerStock("1,5")).toMatchObject({ stock: 1.5 });
    expect(leerStock("0.235")).toMatchObject({ stock: 0.235 });
    expect(leerUnidad("caja x12")).toBeNull();
  });
});

describe("columna de proveedor", () => {
  it("reconoce el proveedor y no lo confunde con la marca", () => {
    const matriz = [
      ["Código", "Producto", "Marca", "Proveedor", "Precio"],
      ["A1", "Hilo negro", "Gütermann", "Distribuidora Sur", 1200],
      ["A2", "Aguja x10", "", "  Mercería   Mayorista ", 800],
      ["A3", "Botón", "", "", 50],
    ];
    const tabla = detectarTabla(matriz)!;
    expect(tabla.mapa.proveedor).toBe(3);
    expect(tabla.mapa.marca).toBe(2);
    const { filas } = interpretarPlanilla(matriz, tabla);
    expect(filas.map((f) => f.proveedor)).toEqual(["Distribuidora Sur", "Mercería Mayorista", null]);
    expect(filas[0].marca).toBe("Gütermann");
  });

  it("acepta otros nombres de columna y descarta el teléfono del proveedor", () => {
    const matriz = [
      ["Artículo", "Tel. proveedor", "Distribuidor"],
      ["Tornillo", "11 2345 6789", "Bulonera Norte"],
    ];
    const tabla = detectarTabla(matriz)!;
    expect(tabla.mapa.proveedor).toBe(2);
    expect(interpretarPlanilla(matriz, tabla).filas[0].proveedor).toBe("Bulonera Norte");
  });

  it("sin columna de proveedor no lo toca", () => {
    const matriz = [
      ["Producto", "Precio"],
      ["Tornillo", 10],
    ];
    const tabla = detectarTabla(matriz)!;
    expect(tabla.mapa.proveedor).toBeUndefined();
    expect(interpretarPlanilla(matriz, tabla).filas[0]).not.toHaveProperty("proveedor");
  });
});

describe("planilla modelo con precio de costo", () => {
  it("carga el precio de venta y también el de costo, el talle, el color y el mínimo", () => {
    const matriz = [
      ["Código", "Producto", "Marca", "Talle o medida", "Color", "Precio de venta", "Precio de costo", "Stock", "Stock mínimo"],
      ["R1", "Remera lisa", "Básica", "M", "Negro", "$ 12.000", "7.500,50", 10, 3],
      ["R2", "Remera lisa", "Básica", "L", "Blanco", 12000, "", 4, ""],
    ];
    const tabla = detectarTabla(matriz)!;
    expect(tabla.mapa).toMatchObject({ precio: 5, costo: 6, medida: 3, color: 4, stock: 7, minimo: 8 });
    const { filas } = interpretarPlanilla(matriz, tabla);
    expect(filas[0]).toMatchObject({ precio: 12000, costo: 7500.5, medida: "M", color: "Negro", stock: 10, minimo: 3 });
    expect(filas[1]).toMatchObject({ costo: null, minimo: null });
  });
});
