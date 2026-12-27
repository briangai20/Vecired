import { describe, expect, it } from "vitest";
import { buscarSecciones } from "./buscar-secciones";
import { SECCIONES } from "./secciones";

const todas = SECCIONES.map((s) => ({ ...s, disponible: "ok" }));
const busca = (q: string, secciones = todas) => buscarSecciones(secciones, q).lista.map((s) => s.clave);

describe("buscar secciones del panel", () => {
  it("encuentra por nombre, sin acentos y con parte de la palabra", () => {
    expect(busca("vencimientos")[0]).toBe("vencimientos");
    expect(busca("resenas")[0]).toBe("resenas");
    expect(busca("estad")[0]).toBe("estadisticas");
    expect(busca("caja")[0]).toBe("caja");
  });
  it("encuentra por lo que uno diría", () => {
    expect(busca("proveedor")[0]).toBe("compras");
    expect(busca("fiado")).toContain("clientes");
    expect(busca("empleados")).toEqual(["equipo"]);
    expect(busca("inventario")).toEqual(["conteo"]);
    expect(busca("cuánto debo")[0]).toBe("deudas");
    expect(busca("alquiler")).toEqual(["ganancia_mes"]);
    expect(busca("cuánto gané")[0]).toBe("ganancia_mes");
    expect(busca("contador")[0]).toBe("contador");
    expect(busca("afip")).toEqual(["facturas"]);
    expect(busca("horarios")).toEqual(["comercio"]);
    expect(busca("soporte")).toEqual(["ayuda"]);
  });
  it("perdona errores al escribir", () => {
    const r = buscarSecciones(todas, "vensimientos");
    expect(r.lista[0].clave).toBe("vencimientos");
    expect(r.aprox).toBe(true);
  });
  it("suma las pantallas que no están en el menú y dice dónde quedan", () => {
    expect(busca("cartel")).toEqual(["cartel"]);
    expect(buscarSecciones(todas, "contar").lista[0]).toMatchObject({ clave: "conteo", dentroDe: "Productos y stock" });
  });
  it("no muestra lo apagado ni lo que no tiene permiso; lo del plan sí", () => {
    const con = (id: string, disponible: string) => todas.map((s) => (s.id === id ? { ...s, disponible } : s));
    expect(busca("vencimientos", con("vencimientos", "apagada"))).toEqual([]);
    expect(busca("cartel", con("comercio", "sin-permiso"))).toEqual([]);
    expect(busca("vencimientos", con("vencimientos", "fuera-del-plan"))).toEqual(["vencimientos"]);
  });
  it("vacío no muestra nada, y lo que no existe tampoco", () => {
    expect(busca("  ")).toEqual([]);
    expect(busca("xylofon")).toEqual([]);
  });
});
