import { describe, expect, it } from "vitest";
import { detectarTabla, interpretarPlanilla } from "./importar";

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
