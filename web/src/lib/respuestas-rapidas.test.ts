import { describe, expect, it } from "vitest";
import { conRespuesta, respuestasPara } from "./respuestas-rapidas";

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
