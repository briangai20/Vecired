import { describe, expect, it } from "vitest";
import { ajustar, cantidadDe, cantidadPorImporte, enChico, filtrarCantidad, importe, leerCantidad, limpiarCantidad, porUnidad, sumarCantidades, textoCantidad, unidadDe } from "./peso";

describe("venta por peso", () => {
  it("escribe las cantidades", () => {
    expect(textoCantidad(38)).toBe("38");
    expect(textoCantidad(1500)).toBe("1500");
    expect(textoCantidad(1.5, "kg")).toBe("1,5 kg");
    expect(textoCantidad(0.1 + 0.2, "metro")).toBe("0,3 m");
    expect(cantidadDe(2, "unidad", "Hilo")).toBe("2 × Hilo");
    expect(cantidadDe(0.235, "kg", "Queso")).toBe("0,235 kg de Queso");
    expect(enChico(0.235, "kg")).toBe("235 g");
    expect(enChico(1.25, "metro")).toBe("125 cm");
    expect(porUnidad("litro")).toBe("/l");
    expect(porUnidad(undefined)).toBe("");
    expect(unidadDe("cajón")).toBe("unidad");
  });

  it("lee lo que se escribe", () => {
    expect(leerCantidad("0,235", "kg")).toBe(0.235);
    expect(leerCantidad(".5", "kg")).toBe(0.5);
    expect(leerCantidad("0,", "kg")).toBe(0);
    expect(leerCantidad("", "kg")).toBeNull();
    expect(leerCantidad(",", "kg")).toBeNull();
    expect(leerCantidad("3", "unidad")).toBe(3);
    expect(filtrarCantidad("0.2359x", "kg")).toBe("0,235");
    expect(filtrarCantidad("1,2,3", "kg")).toBe("1,23");
    expect(filtrarCantidad("1,5", "unidad")).toBe("15");
    expect(ajustar(2.4, "unidad")).toBe(2);
    expect(limpiarCantidad(0, 9999)).toBe(0.001);
    expect(limpiarCantidad(20000, 9999)).toBe(9999);
  });

  it("cobra lo mismo que la base", () => {
    expect(importe(12345, 0.235)).toBe(2901.08);
    expect(importe(12345, 0.1)).toBe(1234.5);
    expect(importe(180, 1)).toBe(180);
    expect(importe(99.99, 3)).toBe(299.97);
  });

  it("calcula cuánto es por un importe", () => {
    expect(cantidadPorImporte(2000, 12345)).toBe(0.162);
    expect(cantidadPorImporte(2000, 0)).toBeNull();
    expect(cantidadPorImporte(0, 100)).toBeNull();
  });

  it("suma listas mezcladas", () => {
    expect(sumarCantidades([])).toBe("0 unidades");
    expect(sumarCantidades([{ cantidad: 1 }])).toBe("1 unidad");
    expect(sumarCantidades([{ cantidad: 2 }, { cantidad: 0.1, unidad: "kg" }, { cantidad: 0.2, unidad: "kg" }])).toBe("2 unidades y 0,3 kg");
    expect(sumarCantidades([{ cantidad: 2 }, { cantidad: 1, unidad: "kg" }, { cantidad: 1.5, unidad: "metro" }])).toBe("2 unidades, 1 kg y 1,5 m");
  });
});
