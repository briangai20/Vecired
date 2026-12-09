import { describe, expect, it } from "vitest";
import { coincideExacto, palabrasBuscadas, singular } from "./busqueda";

describe("singular", () => {
  it("saca el plural", () => {
    expect(singular("mascotas")).toBe("mascota");
    expect(singular("herrajes")).toBe("herraje");
    expect(singular("flores")).toBe("flor");
    expect(singular("electricidades")).toBe("electricidad");
    expect(singular("tornillos")).toBe("tornillo");
  });
  it("no toca palabras cortas ni las que no terminan en s", () => {
    expect(singular("gas")).toBe("gas");
    expect(singular("martillo")).toBe("martillo");
    expect(singular("4x40")).toBe("4x40");
  });
});

describe("palabrasBuscadas", () => {
  it("encuentra el singular y el plural", () => {
    const b = palabrasBuscadas("Mascotas");
    expect(coincideExacto("PetSociety Mascota", b)).toBe(true);
    expect(coincideExacto("PetSociety MASCOTAS", b)).toBe(true);
    expect(coincideExacto("Tornillos 4x40 (x100)", palabrasBuscadas("tornillo 4x40"))).toBe(true);
  });
  it("saca las palabras de relleno", () => {
    expect(palabrasBuscadas("alimento para perros")).toEqual(["alimento", "perro"]);
  });
});
