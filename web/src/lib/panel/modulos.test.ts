import { describe, expect, it } from "vitest";
import { MODULOS, seccionApagada, sugeridos, tipoRubro, usaFuncion } from "./modulos";
import { SECCIONES } from "./secciones";

describe("mi gestión", () => {
  it("reconoce el rubro aunque lo escriban distinto", () => {
    expect(tipoRubro("KIOSCO 24 hs")).toBe("almacen");
    expect(tipoRubro("Almacén")).toBe("almacen");
    expect(tipoRubro("Pinturería")).toBe("ferreteria");
    expect(tipoRubro("Herrajes")).toBe("ferreteria");
    expect(tipoRubro("mercería")).toBe("merceria");
    expect(tipoRubro("MASCOTAS")).toBe("mascotas");
    expect(tipoRubro("Librería")).toBe("general");
  });

  it("sugiere según el rubro", () => {
    expect(sugeridos("Kiosco", false)).toEqual(["ticket", "promos", "clientes", "compras", "vencimientos", "perdidas"]);
    expect(sugeridos("Ferretería", false)).toEqual(["listas", "clientes", "compras"]);
    expect(sugeridos("Mercería", false)).toEqual(["promos", "listas", "clientes", "compras"]);
    expect(sugeridos("Mascotas", false)).toEqual(["promos", "clientes", "compras", "vencimientos", "perdidas"]);
    expect(sugeridos("Juguetería", false)).toEqual(["promos", "clientes", "compras"]);
  });

  it("los pases solo se sugieren con más de un local", () => {
    expect(sugeridos("Ferretería", true)).toContain("pases");
    expect(sugeridos("Ferretería", false)).not.toContain("pases");
  });

  it("sin elegir se ve todo; lo apagado se esconde y lo fijo no", () => {
    expect(usaFuncion(null, "promos")).toBe(true);
    expect(seccionApagada(null, "promos")).toBe(false);
    expect(seccionApagada([], "promos")).toBe(true);
    expect(seccionApagada(["compras"], "reponer")).toBe(false);
    expect(seccionApagada([], "reponer")).toBe(true);
    for (const id of ["resumen", "mostrador", "productos", "reservas", "caja", "gestion"]) expect(seccionApagada([], id)).toBe(false);
  });

  it("cada función apunta a secciones que existen", () => {
    const ids = new Set(SECCIONES.map((s) => s.id));
    for (const m of MODULOS) for (const s of m.secciones) expect(ids.has(s)).toBe(true);
  });
});
