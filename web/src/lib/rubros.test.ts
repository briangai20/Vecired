import { describe, expect, it } from "vitest";
import { claveRubro, nombreRubro } from "./rubros";

describe("claveRubro", () => {
  it("junta mayúsculas, acentos y plural", () => {
    const iguales = ["Mascota", "MASCOTAS", " mascotas "].map(claveRubro);
    expect(new Set(iguales).size).toBe(1);
    expect(claveRubro("Herrajes")).toBe(claveRubro("herraje"));
    expect(claveRubro("Ferretería")).toBe(claveRubro("FERRETERIAS"));
    expect(claveRubro("Flores")).toBe(claveRubro("flor"));
    expect(claveRubro("Electricidad")).toBe(claveRubro("electricidades"));
  });

  it("no separa rubros distintos ni recorta palabras cortas", () => {
    expect(claveRubro("Mercería")).not.toBe(claveRubro("Ferretería"));
    expect(claveRubro("gas")).toBe("gas");
  });
});

describe("nombreRubro", () => {
  it("deja la primera en mayúscula", () => {
    expect(nombreRubro("MASCOTAS")).toBe("Mascotas");
  });
});
