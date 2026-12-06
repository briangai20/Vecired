import { describe, expect, it } from "vitest";
import { diasHasta, estadoVencimiento, sumarDias } from "./vencimientos";

describe("vencimientos", () => {
  it("cuenta los días aunque cambie el mes o el año", () => {
    expect(diasHasta("2026-12-05", "2026-12-05")).toBe(0);
    expect(diasHasta("2027-01-02", "2026-12-30")).toBe(3);
    expect(diasHasta("2026-12-01", "2026-12-05")).toBe(-4);
    expect(sumarDias("2026-12-29", 7)).toBe("2027-01-05");
  });

  it("agrupa y lo dice en criollo", () => {
    const hoy = "2026-12-05";
    expect(estadoVencimiento("2026-12-01", hoy)).toEqual({ dias: -4, grupo: "vencido", texto: "Venció hace 4 días" });
    expect(estadoVencimiento("2026-12-04", hoy).texto).toBe("Venció ayer");
    expect(estadoVencimiento("2026-12-05", hoy)).toMatchObject({ grupo: "semana", texto: "Vence hoy" });
    expect(estadoVencimiento("2026-12-06", hoy).texto).toBe("Vence mañana");
    expect(estadoVencimiento("2026-12-12", hoy)).toMatchObject({ grupo: "semana", texto: "Vence en 7 días" });
    expect(estadoVencimiento("2026-12-13", hoy).grupo).toBe("mes");
    expect(estadoVencimiento("2027-02-10", hoy)).toEqual({ dias: 67, grupo: "despues", texto: "Vence el 10/02/2027" });
  });
});
