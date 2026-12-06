import { describe, expect, it } from "vitest";
import { armarLista, precioLista } from "./lista-precios";

const items = [
  { nombre: "Yerba Playadito", medida: "1 kg", grupo: "Almacén", precio: 4200 },
  { nombre: "Azúcar 1 kg", medida: "1 kg", grupo: "Almacén", precio: 1350.5, oferta: 1200 },
  { nombre: "Lavandina", grupo: "", precio: 900, promo: "4x3" },
  { nombre: "Detergente *oferta*", grupo: "Limpieza", precio: 1100, oferta: 1300 },
];

describe("lista de precios", () => {
  it("precio sin centavos si es redondo", () => {
    expect(precioLista(1150)).toBe("$ 1.150");
    expect(precioLista(99.5)).toBe("$ 99,50");
  });

  it("agrupa por rubro con Otros al final, marca ofertas y promos y limpia el formato", () => {
    expect(armarLista(items, { comercio: "Almacén Don Pepe", fecha: "2026-12-05", saludo: "¡Hola! Te paso la lista", agrupar: true, enlace: "https://vecired.com.ar/comercio/3" })).toBe(
      [
        "¡Hola! Te paso la lista",
        "",
        "*Almacén Don Pepe* · Lista de precios",
        "Actualizada el 5/12/2026",
        "",
        "*ALMACÉN*",
        "• Azúcar 1 kg: ~$ 1.350,50~ *$ 1.200* 🔥",
        "• Yerba Playadito 1 kg: $ 4.200",
        "",
        "*LIMPIEZA*",
        "• Detergente oferta: $ 1.100",
        "",
        "*OTROS*",
        "• Lavandina: $ 900 (4x3)",
        "",
        "Precios sujetos a cambio.",
        "Reservá y retirá en el local: https://vecired.com.ar/comercio/3",
      ].join("\n"),
    );
  });

  it("sin agrupar, sin saludo y sin enlace", () => {
    expect(armarLista(items.slice(0, 2), { comercio: "X", fecha: "2026-01-09" })).toBe(
      ["*X* · Lista de precios", "Actualizada el 9/1/2026", "", "• Azúcar 1 kg: ~$ 1.350,50~ *$ 1.200* 🔥", "• Yerba Playadito 1 kg: $ 4.200", "", "Precios sujetos a cambio."].join("\n"),
    );
  });
});
