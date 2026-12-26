import { describe, expect, it } from "vitest";
import { estadoOferta } from "./ofertas-fechas";

describe("estado de una oferta según sus fechas", () => {
  const hoy = "2026-12-26";
  it("sin día de inicio ya empezó", () => expect(estadoOferta({ desde: null, hasta: "2026-12-30" }, hoy)).toBe("vigente"));
  it("espera hasta el día que empieza, y ese día ya vale", () => {
    expect(estadoOferta({ desde: "2026-12-27", hasta: "2026-12-30" }, hoy)).toBe("programada");
    expect(estadoOferta({ desde: hoy, hasta: "2026-12-30" }, hoy)).toBe("vigente");
  });
  it("vale todo el último día", () => {
    expect(estadoOferta({ desde: null, hasta: hoy }, hoy)).toBe("vigente");
    expect(estadoOferta({ desde: "2026-12-20", hasta: "2026-12-25" }, hoy)).toBe("vencida");
  });
});
