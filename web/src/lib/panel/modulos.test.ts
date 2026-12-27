import { describe, expect, it } from "vitest";
import { MODULOS, modulosPara, novedades, seccionApagada, sugeridos, tipoRubro, usaFuncion } from "./modulos";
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
    expect(sugeridos("Kiosco", false)).toEqual(["ticket", "turnos", "mas_vendidos", "ventas_espera", "dos_medios", "cambios", "peso", "redondeo", "promos", "clientes", "compras", "deudas", "ganancia_mes", "contador", "maximo", "revision", "espera", "baja_precio", "responde", "vencimientos", "perdidas"]);
    expect(sugeridos("Ferretería", false)).toEqual(["mas_vendidos", "ventas_espera", "dos_medios", "cambios", "peso", "redondeo", "presupuestos", "listas", "clientes", "compras", "deudas", "ganancia_mes", "contador", "revision", "espera", "baja_precio", "responde"]);
    expect(sugeridos("Mercería", false)).toEqual(["mas_vendidos", "ventas_espera", "dos_medios", "cambios", "peso", "redondeo", "presupuestos", "promos", "listas", "clientes", "compras", "deudas", "ganancia_mes", "contador", "revision", "espera", "baja_precio", "responde"]);
    expect(sugeridos("Mascotas", false)).toEqual(["mas_vendidos", "ventas_espera", "dos_medios", "cambios", "peso", "redondeo", "promos", "clientes", "compras", "deudas", "ganancia_mes", "contador", "maximo", "revision", "espera", "baja_precio", "responde", "vencimientos", "perdidas"]);
    expect(sugeridos("Juguetería", false)).toEqual(["mas_vendidos", "ventas_espera", "dos_medios", "cambios", "presupuestos", "promos", "clientes", "compras", "deudas", "ganancia_mes", "contador", "revision", "espera", "baja_precio", "responde"]);
  });

  it("el pago online se ofrece solo si Mercado Pago está habilitado", () => {
    expect(modulosPara(false).some((m) => m.id === "pago_online")).toBe(false);
    expect(modulosPara(false, true).some((m) => m.id === "pago_online")).toBe(true);
    expect(usaFuncion(null, "pago_online")).toBe(false);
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
    expect(seccionApagada(["deudas"], "deudas")).toBe(true);
    expect(seccionApagada(["deudas", "compras"], "deudas")).toBe(false);
    expect(seccionApagada(["compras"], "deudas")).toBe(true);
    for (const id of ["resumen", "mostrador", "productos", "reservas", "caja", "gestion"]) expect(seccionApagada([], id)).toBe(false);
  });

  it("las etiquetas de balanza, solo a quien suele tener una", () => {
    for (const r of ["Fiambrería", "Verdulería", "Carnicería"]) expect(sugeridos(r, false)).toContain("balanza");
    for (const r of ["Kiosco", "Ferretería", "Librería"]) expect(sugeridos(r, false)).not.toContain("balanza");
  });

  it("las recetas, a quien prepara lo que vende", () => {
    for (const r of ["Panadería", "Rotisería", "Fiambrería", "Casa de pastas"]) expect(sugeridos(r, false)).toContain("recetas");
    for (const r of ["Kiosco", "Ferretería", "Mercería", "Verdulería"]) expect(sugeridos(r, false)).not.toContain("recetas");
  });

  it("los pedidos con envío, a quien vende comida", () => {
    for (const r of ["Rotisería", "Pizzería", "Panadería", "Verdulería"]) expect(sugeridos(r, false)).toContain("encargos");
    for (const r of ["Kiosco", "Ferretería", "Mercería", "Librería"]) expect(sugeridos(r, false)).not.toContain("encargos");
  });

  it("lo nuevo no se prende solo y se avisa una vez a quien le sirve", () => {
    expect(usaFuncion(null, "turnos")).toBe(false);
    expect(usaFuncion(["turnos"], "turnos")).toBe(true);
    const antes = "2026-12-23T12:00:00Z";
    const ids = (f: string[] | null, cuando: string | null, rubro: string) => novedades(f, cuando, rubro, false).map((m) => m.id);
    expect(ids(["ticket"], antes, "Kiosco")).toEqual(["turnos", "peso", "redondeo", "maximo"]);
    expect(ids(["turnos", "peso", "redondeo", "maximo"], antes, "Kiosco")).toEqual([]);
    expect(ids(["ticket"], "2026-12-23T16:32:00Z", "Kiosco")).toEqual(["peso", "redondeo", "maximo"]);
    expect(ids(["ticket"], "2026-12-23T16:44:00Z", "Kiosco")).toEqual(["redondeo", "maximo"]);
    expect(ids(["ticket"], "2026-12-23T17:09:00Z", "Kiosco")).toEqual(["maximo"]);
    expect(ids(["ticket"], "2026-12-23T18:29:00Z", "Kiosco")).toEqual([]);
    expect(ids(["ticket"], antes, "Ferretería")).toEqual(["peso", "redondeo", "presupuestos"]);
    expect(ids(["ticket"], antes, "Librería")).toEqual(["presupuestos"]);
    expect(ids(null, null, "Kiosco")).toEqual([]);
  });

  it("cada función apunta a secciones que existen", () => {
    const ids = new Set(SECCIONES.map((s) => s.id));
    for (const m of MODULOS) for (const s of m.secciones) expect(ids.has(s)).toBe(true);
  });
});
