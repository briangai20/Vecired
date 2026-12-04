import { describe, expect, it } from "vitest";
import { cuantoPedir, enlaceWhatsapp, hayQueReponer, hoyAR } from "./gestion";

describe("enlaceWhatsapp", () => {
  const n = (tel: string) => enlaceWhatsapp(tel, "hola").split("?")[0];
  it("sin teléfono deja elegir el contacto", () => {
    expect(enlaceWhatsapp(null, "hola que tal")).toBe("https://wa.me/?text=hola%20que%20tal");
  });
  it("arma el número internacional con 549", () => {
    expect(n("11 4444-5555")).toBe("https://wa.me/5491144445555");
    expect(n("011 4444-5555")).toBe("https://wa.me/5491144445555");
    expect(n("+54 9 11 4444-5555")).toBe("https://wa.me/5491144445555");
  });
  it("saca el 15 de los celulares", () => {
    expect(n("011 15 4444-5555")).toBe("https://wa.me/5491144445555");
    expect(n("0221 15 444-5555")).toBe("https://wa.me/5492214445555");
    expect(n("2324 15 44-5555")).toBe("https://wa.me/5492324445555");
  });
  it("agrega el 9 si vino con +54 sin el 9", () => {
    expect(n("+54 11 4444-5555")).toBe("https://wa.me/5491144445555");
  });
  it("si el número está mal cargado deja elegir el contacto en vez de mandarlo a otro", () => {
    expect(n("15 4444-5555")).toBe("https://wa.me/");
    expect(n("123")).toBe("https://wa.me/");
  });
});

describe("stock", () => {
  it("hay que reponer cuando llega al mínimo (solo con stock exacto)", () => {
    expect(hayQueReponer({ modo: "exacto", stock: 3, stock_minimo: 3 })).toBe(true);
    expect(hayQueReponer({ modo: "exacto", stock: 4, stock_minimo: 3 })).toBe(false);
    expect(hayQueReponer({ modo: "semaforo", stock: 0, stock_minimo: 3 })).toBe(false);
  });
  it("cuánto pedir: hasta el doble del mínimo, al menos 1", () => {
    expect(cuantoPedir({ modo: "exacto", stock: 1, stock_minimo: 5 })).toBe(9);
    expect(cuantoPedir({ modo: "exacto", stock: 0, stock_minimo: 0 })).toBe(1);
  });
});

describe("hoyAR", () => {
  it("usa la fecha de Argentina aunque en UTC ya sea otro día", () => {
    expect(hoyAR(new Date("2026-12-01T02:00:00Z"))).toEqual({ semana: 1, mes: 30, fecha: "2026-11-30", ultimoDelMes: 30 });
  });
});
