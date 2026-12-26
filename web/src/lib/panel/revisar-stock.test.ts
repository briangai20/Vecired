import { describe, expect, it } from "vitest";
import { disponibilidad } from "@/lib/formato";
import { diasParaVencer, ordenarRevision } from "./revisar-stock";

const ahora = new Date("2026-12-24T12:00:00Z");
const hace = (dias: number) => new Date(ahora.getTime() - dias * 86_400_000).toISOString();
const p = (modo: "exacto" | "semaforo" | "consultar", dias: number) => ({ modo, actualizado_en: hace(dias), stock: 5, semaforo: "hay" as const, unidad: "unidad" as const });

describe("revisar el stock antes de que figure sin confirmar", () => {
  it("con cantidad exacta: 15 días, y avisa 2 antes", () => {
    expect(diasParaVencer(p("exacto", 12), ahora)).toBe(null);
    expect(diasParaVencer(p("exacto", 13), ahora)).toBe(2);
    expect(diasParaVencer(p("exacto", 14.5), ahora)).toBe(1);
    expect(diasParaVencer(p("exacto", 15.1), ahora)).toBe(0);
  });
  it("con hay / poco: 3 días, y avisa 1 antes", () => {
    expect(diasParaVencer(p("semaforo", 1.5), ahora)).toBe(null);
    expect(diasParaVencer(p("semaforo", 2.5), ahora)).toBe(1);
    expect(diasParaVencer(p("semaforo", 3.1), ahora)).toBe(0);
    expect(diasParaVencer(p("consultar", 90), ahora)).toBe(null);
  });
  it("vence justo cuando la página lo muestra sin confirmar", () => {
    for (const modo of ["exacto", "semaforo"] as const)
      for (const d of [0, 2.9, 3.1, 7.5, 14.9, 15.1, 40]) expect(diasParaVencer(p(modo, d), ahora) === 0).toBe(disponibilidad(p(modo, d), ahora).texto === "Stock sin confirmar");
  });
  it("lo agotado no vence ni hay que revisarlo", () => {
    for (const x of [{ ...p("exacto", 40), stock: 0 }, { ...p("semaforo", 40), semaforo: "no" as const }]) {
      expect(diasParaVencer(x, ahora)).toBe(null);
      expect(disponibilidad(x, ahora)).toMatchObject({ tono: "no", sePuede: false });
    }
  });
  it("primero lo más visto y, si empatan, lo que tiene menos", () => {
    const x = (nombre: string, visitas: number, stock: number | null) => ({ nombre, visitas, stock });
    expect(ordenarRevision([x("c", 0, null), x("a", 0, 9), x("b", 0, 1), x("d", 5, 50)]).map((y) => y.nombre)).toEqual(["d", "b", "a", "c"]);
  });
});
