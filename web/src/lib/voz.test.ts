import { describe, expect, it } from "vitest";
import { claseReconocedor, limpiarDictado, mensajeDeVoz } from "./voz";

describe("buscar hablando", () => {
  it("limpia lo que agrega el navegador", () => {
    expect(limpiarDictado(" Collar  rojo. ")).toBe("Collar rojo");
    expect(limpiarDictado("¿Tenés yerba?")).toBe("Tenés yerba");
    expect(limpiarDictado("tornillo 4,5")).toBe("tornillo 4,5");
    expect(limpiarDictado("...")).toBe("");
  });
  it("avisa qué pasó, menos si la persona lo cortó", () => {
    expect(mensajeDeVoz("aborted")).toBeNull();
    expect(mensajeDeVoz("not-allowed")).toMatch(/bloqueado/);
    expect(mensajeDeVoz("otro")).toMatch(/Escribilo/);
  });
  it("sin navegador (en el servidor) no hay reconocedor", () => {
    expect(claseReconocedor()).toBeNull();
  });
});
