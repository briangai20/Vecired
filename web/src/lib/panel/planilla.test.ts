import { describe, expect, it } from "vitest";
import { nombreMes, rangoMes } from "./planilla";

describe("planilla del mes", () => {
  it("rangoMes va de las 0 h del día 1 a las 0 h del mes siguiente, en hora de Argentina", () => {
    expect(rangoMes("2026-11")).toEqual({ desde: "2026-11-01T03:00:00.000Z", hasta: "2026-12-01T03:00:00.000Z" });
    expect(rangoMes("2026-12")).toEqual({ desde: "2026-12-01T03:00:00.000Z", hasta: "2027-01-01T03:00:00.000Z" });
  });
  it("nombreMes", () => {
    expect(nombreMes("2026-11")).toBe("Noviembre de 2026");
  });
});
