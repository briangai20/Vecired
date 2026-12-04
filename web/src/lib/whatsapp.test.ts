import { describe, expect, it } from "vitest";
import { enlaceWhatsapp, numeroWhatsapp } from "./whatsapp";

describe("numeroWhatsapp", () => {
  it("acepta el número como lo escribe la gente", () => {
    for (const v of ["11 4444-5555", "011 4444-5555", "011 15 4444-5555", "+54 9 11 4444-5555", "+54 11 4444-5555", "5491144445555"]) expect(numeroWhatsapp(v)).toBe("5491144445555");
    expect(numeroWhatsapp("0230 15 412-3456")).toBe("5492304123456");
    expect(numeroWhatsapp("2324 15 44-5555")).toBe("5492324445555");
  });
  it("null si no tiene las cifras de un celular", () => {
    expect(numeroWhatsapp("15 4444-5555")).toBeNull();
    expect(numeroWhatsapp("")).toBeNull();
    expect(numeroWhatsapp(null)).toBeNull();
  });
});

describe("enlaceWhatsapp del sitio", () => {
  it("con mensaje y sin mensaje", () => {
    expect(enlaceWhatsapp("11 4444-5555", "Hola, ¿tienen pan?")).toBe("https://wa.me/5491144445555?text=Hola%2C%20%C2%BFtienen%20pan%3F");
    expect(enlaceWhatsapp("11 4444-5555")).toBe("https://wa.me/5491144445555");
    expect(enlaceWhatsapp("123")).toBeNull();
  });
});
