import { describe, expect, it } from "vitest";
import { dejaSugerido, porCajero, textoDiferencia } from "./turnos";

describe("turnos por cajero", () => {
  it("al pasar la caja queda todo; al cerrar, el fondo", () => {
    expect(dejaSugerido(12000, 5000, true)).toBe(12000);
    expect(dejaSugerido(12000, 5000, false)).toBe(5000);
    expect(dejaSugerido(3000, 5000, false)).toBe(3000);
  });

  it("dice cómo cerró", () => {
    const p = (n: number) => `$${n}`;
    expect(textoDiferencia(0, p)).toBe("cerró justo");
    expect(textoDiferencia(-200, p)).toBe("faltaron $200");
    expect(textoDiferencia(50, p)).toBe("sobraron $50");
  });

  it("junta por cajero sin compensar faltantes con sobrantes", () => {
    const c = (cajero: string | null, esperado: number, contado: number) => ({ cajero, efectivo_esperado: esperado, efectivo_contado: String(contado) });
    expect(porCajero([c("Beto", 100, 100), c("Ana", 1000, 800), c("ANA ", 500, 550), c(null, 10, 0)])).toEqual([
      { nombre: "Ana", turnos: 2, justos: 0, faltante: 200, sobrante: 50 },
      { nombre: "Beto", turnos: 1, justos: 1, faltante: 0, sobrante: 0 },
    ]);
  });
});
