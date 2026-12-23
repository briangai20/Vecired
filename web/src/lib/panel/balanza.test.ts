import { describe, expect, it } from "vitest";
import { cantidadDeEtiqueta, esDeBalanza, formatosDe, leerEtiqueta, lecturasPosibles, productoDeEtiqueta, type FormatoBalanza } from "./balanza";
import { verificadorEan } from "./codigo-barras";

const con = (doce: string) => doce + verificadorEan(doce);
const peso5: FormatoBalanza = { prefijo: "20", producto: 5, valor: "peso" };
const pesos5: FormatoBalanza = { prefijo: "21", producto: 5, valor: "pesos" };
const centavos4: FormatoBalanza = { prefijo: "22", producto: 4, valor: "centavos" };
const queso = { nombre: "Queso", precio: 12345, unidad: "kg" };

describe("etiquetas de balanza", () => {
  it("reconoce las etiquetas por el 2 y el verificador", () => {
    expect(esDeBalanza("2012345012509")).toBe(true);
    expect(esDeBalanza("2012345012508")).toBe(false);
    expect(esDeBalanza("7790895000997")).toBe(false);
    expect(esDeBalanza("123")).toBe(false);
  });

  it("lee el peso o el importe según el formato del prefijo", () => {
    const f = [peso5, pesos5, centavos4];
    expect(leerEtiqueta(con("200012300235"), f)).toMatchObject({ producto: "123", valor: "peso", cuanto: 0.235 });
    expect(leerEtiqueta(con("210012302901"), f)).toMatchObject({ producto: "123", valor: "pesos", cuanto: 2901 });
    expect(leerEtiqueta(con("220123290108"), f)).toMatchObject({ producto: "123", valor: "centavos", cuanto: 2901.08 });
    expect(leerEtiqueta(con("290012300235"), f)).toBeNull();
    expect(leerEtiqueta("7790895000997", f)).toBeNull();
  });

  it("propone las lecturas posibles, sin las que no pueden ser", () => {
    const l = lecturasPosibles(con("200012300500"));
    expect(l).toContainEqual({ formato: peso5, lectura: expect.objectContaining({ producto: "123", cuanto: 0.5 }) });
    expect(l.every((x) => x.lectura.valor !== "peso" || x.lectura.cuanto <= 50)).toBe(true);
    // Todas se ven distintas: el dueño puede elegir.
    const vistas = l.map((x) => `${x.lectura.producto} ${x.lectura.valor === "peso" ? "kg" : "$"} ${x.lectura.cuanto}`);
    expect(new Set(vistas).size).toBe(vistas.length);
    expect(lecturasPosibles("7790895000997")).toEqual([]);
  });

  it("encuentra el producto con o sin ceros, y nunca un código de barras largo", () => {
    const l = leerEtiqueta(con("200012300235"), [peso5])!;
    const ps = [
      { id: 1, codigo: "2000123", unidad: "kg" },
      { id: 2, codigo: "123", unidad: "unidad" },
      { id: 3, codigo: "00123", unidad: "kg" },
    ];
    expect(productoDeEtiqueta(ps, l)?.id).toBe(3);
    expect(productoDeEtiqueta(ps.slice(0, 2), l)?.id).toBe(2);
    expect(productoDeEtiqueta([{ id: 4, codigo: null }], l)).toBeNull();
  });

  it("con el importe, vuelve al peso de la balanza", () => {
    for (const g of [5, 235, 500, 1235, 7890]) {
      const total = Math.round((12345 * g) / 1000); // la balanza imprime pesos enteros
      expect(cantidadDeEtiqueta({ codigo: "", producto: "123", valor: "pesos", cuanto: total }, queso)).toEqual({ cantidad: g / 1000 });
    }
  });
  it("si el precio de la balanza es otro, no cobra más de lo que dice la etiqueta", () => {
    for (let cuanto = 100; cuanto < 9000; cuanto += 37) {
      const r = cantidadDeEtiqueta({ codigo: "", producto: "123", valor: "pesos", cuanto }, queso);
      expect("cantidad" in r && Math.round(r.cantidad * 12345 * 100) / 100 <= cuanto + 0.5).toBe(true);
    }
  });

  it("lo que va por unidad: solo con importe y si coincide con el precio", () => {
    const pan = { nombre: "Pan dulce", precio: 1500, unidad: "unidad" };
    const l = { codigo: "", producto: "9" };
    expect(cantidadDeEtiqueta({ ...l, valor: "pesos", cuanto: 3000 }, pan)).toEqual({ cantidad: 2 });
    expect(cantidadDeEtiqueta({ ...l, valor: "pesos", cuanto: 3100 }, pan)).toHaveProperty("error");
    expect(cantidadDeEtiqueta({ ...l, valor: "peso", cuanto: 0.5 }, pan)).toHaveProperty("error");
    expect(cantidadDeEtiqueta({ ...l, valor: "pesos", cuanto: 3000 }, { ...queso, precio: null })).toHaveProperty("error");
    expect(cantidadDeEtiqueta({ ...l, valor: "peso", cuanto: 0 }, queso)).toHaveProperty("error");
  });

  it("descarta formatos guardados que no tienen sentido", () => {
    expect(formatosDe([peso5, { ...peso5, valor: "pesos" }, { prefijo: "77", producto: 5, valor: "peso" }, { prefijo: "23", producto: 9, valor: "peso" }, null, "x"])).toEqual([peso5]);
    expect(formatosDe(null)).toEqual([]);
  });
});
