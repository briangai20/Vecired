import { describe, expect, it } from "vitest";
import { cuandoAbre, mensajeCodigoIngreso } from "./ingreso";

describe("cuandoAbre", () => {
  const ahora = new Date("2026-12-24T23:30:00-03:00");
  it("hoy, mañana u otro día, siempre en hora argentina", () => {
    expect(cuandoAbre("2026-12-24T23:45:00-03:00", ahora)).toBe("hoy a las 23:45");
    expect(cuandoAbre("2026-12-25T08:00:00-03:00", ahora)).toBe("mañana a las 08:00");
    expect(cuandoAbre("2026-12-28T11:00:00Z", ahora)).toBe("el lunes 28/12 a las 08:00");
  });
});

it("el mensaje dice el código y cuánto dura", () => {
  expect(mensajeCodigoIngreso("012345", 1, "La Aguja")).toContain("*012345*");
  expect(mensajeCodigoIngreso("012345", 1, "La Aguja")).toContain("podés usar el panel 1 hora.");
});
