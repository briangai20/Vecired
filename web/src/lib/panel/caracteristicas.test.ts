import { describe, expect, it } from "vitest";
import { caracteristicas, ordenarOpciones } from "./caracteristicas";

describe("caracteristicas", () => {
  it("toma la medida del nombre", () => {
    expect(caracteristicas({ nombre: "Comedero( 19 x 7 CM)" }).medida).toBe("19 x 7 cm");
    expect(caracteristicas({ nombre: "Comelento (23,5 x 18,5 cm)" }).medida).toBe("23,5 x 18,5 cm");
    expect(caracteristicas({ nombre: "Cinta bebé 6 mm (x metro)" }).medida).toBe("6 mm");
    expect(caracteristicas({ nombre: "Lavandina 1,5 L" }).medida).toBe("1,5 l");
    expect(caracteristicas({ nombre: "Alimento perro 15 kilos" }).medida).toBe("15 kg");
  });

  it("no confunde cantidades de un pack con medidas", () => {
    expect(caracteristicas({ nombre: "Agujas de coser x10" }).medida).toBeUndefined();
    expect(caracteristicas({ nombre: "Botones nácar x6" }).medida).toBeUndefined();
  });

  it("separa talle y medida del campo de la ficha", () => {
    expect(caracteristicas({ nombre: "Remera", medida: "XL" })).toMatchObject({ talle: "XL" });
    expect(caracteristicas({ nombre: "Zapatilla", medida: "38" })).toMatchObject({ talle: "38" });
    expect(caracteristicas({ nombre: "Caño", medida: "20 cm" })).toMatchObject({ medida: "20 cm" });
    expect(caracteristicas({ nombre: "Caño", medida: "20 cm" }).talle).toBeUndefined();
  });

  it("toma el talle del nombre", () => {
    expect(caracteristicas({ nombre: "Remera lisa talle m" }).talle).toBe("M");
    expect(caracteristicas({ nombre: "Buzo frisado XL" }).talle).toBe("XL");
    expect(caracteristicas({ nombre: "Lavandina 1,5 L" }).talle).toBeUndefined();
  });

  it("toma el color y el material del nombre (o de la ficha)", () => {
    expect(caracteristicas({ nombre: "Remera negra talle M" }).color).toBe("Negro");
    expect(caracteristicas({ nombre: "Pelota de soga" }).material).toBe("Soga");
    expect(caracteristicas({ nombre: "Hueso de colores con sonido" }).color).toBeUndefined();
    expect(caracteristicas({ nombre: "Remera negra", color: "azul marino" }).color).toBe("Azul marino");
  });

  it("la marca sale solo de la ficha", () => {
    expect(caracteristicas({ nombre: "Yerba", marca: " Taragüí " }).marca).toBe("Taragüí");
    expect(caracteristicas({ nombre: "Yerba" }).marca).toBeUndefined();
  });

  it("ordena los talles de chico a grande", () => {
    expect(["XL", "S", "M", "38"].sort((a, b) => ordenarOpciones("talle", a, b))).toEqual(["S", "M", "XL", "38"]);
  });
});
