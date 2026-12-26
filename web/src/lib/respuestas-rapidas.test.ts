import { describe, expect, it } from "vitest";
import { botonDe, conRespuesta, limpiarFrases, MAX_FRASES, MAX_LETRAS, respuestasPara } from "./respuestas-rapidas";

const r = respuestasPara(true);

describe("respuestas rápidas", () => {
  it("cambian según si la reserva ya se aceptó", () => {
    expect(respuestasPara(false)).not.toEqual(r);
    expect(respuestasPara(false).some((x) => x.texto.includes("separada"))).toBe(false);
  });
  it("llenan el campo vacío y reemplazan a otra frase", () => {
    expect(conRespuesta("  ", r[0].texto, r)).toBe(r[0].texto);
    expect(conRespuesta(r[0].texto, r[1].texto, r)).toBe(r[1].texto);
  });
  it("no borran lo escrito a mano ni se repiten", () => {
    const junto = conRespuesta("Buenas, Ana.", r[0].texto, r);
    expect(junto).toBe(`Buenas, Ana. ${r[0].texto}`);
    expect(conRespuesta(junto, r[0].texto, r)).toBe(junto);
  });
});

describe("frases propias del comercio", () => {
  it("limpia espacios, vacías, repetidas y de más", () => {
    expect(limpiarFrases(["  Tocá   el timbre ", "", "Tocá el timbre", 5, null])).toEqual(["Tocá el timbre"]);
    expect(limpiarFrases(Array.from({ length: 20 }, (_, i) => `Frase ${i}`))).toHaveLength(MAX_FRASES);
    expect(limpiarFrases(["a".repeat(900)])[0]).toHaveLength(MAX_LETRAS);
  });
  it("el botón muestra el comienzo sin cortar palabras", () => {
    expect(botonDe("Tocá el timbre")).toBe("Tocá el timbre");
    expect(botonDe("Tocá el timbre del costado, que el del frente no anda")).toBe("Tocá el timbre del costado…");
    expect(botonDe("a".repeat(50))).toBe(`${"a".repeat(28)}…`);
  });
});
