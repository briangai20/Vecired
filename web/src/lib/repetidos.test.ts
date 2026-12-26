import { describe, expect, it } from "vitest";
import { buscadorDeRepetidos, type DatosProducto } from "./repetidos";

const parecidos = (nuevo: string | DatosProducto, ...tiene: (string | DatosProducto)[]) => {
  const de = (x: string | DatosProducto) => (typeof x === "string" ? { nombre: x } : x);
  return buscadorDeRepetidos(tiene.map(de))(de(nuevo)).length;
};

describe("aviso de producto repetido", () => {
  it("reconoce el mismo aunque cambie cómo se escribe", () => {
    for (const [a, b] of [
      ["hilo negro de coser", "Hilo de coser negro"],
      ["Boton nacar x 6", "Botones nácar x6"],
      ["Correa extensible 5M", "Correa extensible 5 M"],
      ["elastico 1cm x metro", "Elástico 1 cm (por metro)"],
      ["Sepillo saca pelos", "Cepillo saca pelos"],
      ["Tornilo 4x40 (x100)", "Tornillos 4x40 (x100)"],
    ])
      expect(parecidos(a, b), `${a} / ${b}`).toBe(1);
  });
  it("no avisa si es otro producto", () => {
    for (const [a, b] of [
      ["Cierre 30 cm", "Cierre 20 cm"],
      ["Arnes regulable talle M", "Arnes regulable talle L"],
      ["Arnes regulable talle XL", "Arnes regulable talle L"],
      ["Hilo de coser blanco", "Hilo de coser negro"],
      ["Cardina madera chica", "Cardina madera grande"],
      ["Collar con huesos reflectivo", "Collar con huellas reflectivo"],
      ["Juguete interactivo", "Juguete interactivo giratorio"],
      ["Tornillo 4.2 x 32", "Tornillo 4.8 x 50"],
      ["Hi", "Hilo"],
      ["", "Hilo"],
      ["()", "Hilo"],
    ])
      expect(parecidos(a, b), `${a} / ${b}`).toBe(0);
  });
  it("mira la marca, la medida y el color", () => {
    const remera = { nombre: "Remera lisa", color: "Negro", medida: "M" };
    expect(parecidos({ nombre: "Remera lisa", color: "Rojo", medida: "M" }, remera)).toBe(0);
    expect(parecidos({ nombre: "Remera lisa", color: "negra", medida: "M" }, remera)).toBe(1);
    expect(parecidos("Remera lisa", remera)).toBe(1); // todavía no dijo el color
    expect(parecidos("Remera lisa negra M", remera)).toBe(1);
  });
  it("devuelve todos los que coinciden", () => expect(parecidos("caña interactiva", "Caña interactiva", "Caña interactiva", "Tunel interactivo")).toBe(2));
  it("con 2000 productos responde enseguida", () => {
    const buscar = buscadorDeRepetidos(Array.from({ length: 2000 }, (_, i) => ({ nombre: `Tornillo autoperforante ${i} x 50` })));
    const t = performance.now();
    expect(buscar({ nombre: "tornillos autoperforantes 7 x 50" })).toHaveLength(1);
    expect(performance.now() - t).toBeLessThan(200);
  });
});
