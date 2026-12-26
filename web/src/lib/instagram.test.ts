import { describe, expect, it } from "vitest";
import { usuarioInstagram } from "./instagram";

describe("usuario de Instagram", () => {
  it("acepta el usuario, con @ o el enlace", () => {
    for (const t of ["mi.comercio", "@Mi.Comercio", " @mi.comercio ", "https://www.instagram.com/mi.comercio/", "instagram.com/mi.comercio?igsh=abc"]) expect(usuarioInstagram(t)).toEqual({ usuario: "mi.comercio" });
  });
  it("vacío: no hay Instagram", () => {
    expect(usuarioInstagram("  ")).toEqual({ usuario: null });
  });
  it("rechaza otras páginas y textos", () => {
    for (const t of ["https://facebook.com/mi", "mi comercio", "miweb.com", "a".repeat(31), "javascript:alert(1)"]) expect(usuarioInstagram(t).error).toBeTruthy();
  });
});
