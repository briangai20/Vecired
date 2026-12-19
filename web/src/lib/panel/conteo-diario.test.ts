import { describe, expect, it } from "vitest";
import { paraContarHoy, textoMotivo, type DatoConteo } from "./conteo-diario";

const ahora = new Date("2026-12-19T15:00:00Z").getTime();
const inicioHoy = new Date("2026-12-19T03:00:00Z").getTime();
const hace = (dias: number) => new Date(ahora - dias * 86_400_000).toISOString();
const d = (id: number, x: Partial<DatoConteo> = {}): DatoConteo => ({ id, stock: 5, vendido30: 0, contadoEn: hace(10), diferencias: 0, ...x });

describe("qué contar hoy", () => {
  it("primero el stock negativo, después lo nunca contado", () => {
    const r = paraContarHoy([d(1), d(2, { contadoEn: null }), d(3, { stock: -2 })], 2, ahora, inicioHoy);
    expect(r.map((x) => [x.id, x.motivo])).toEqual([
      [3, "negativo"],
      [2, "nunca"],
    ]);
  });
  it("lo que se vende y lo que tuvo diferencias pesa más", () => {
    const r = paraContarHoy([d(1), d(2, { vendido30: 25 }), d(3, { diferencias: 2 })], 3, ahora, inicioHoy);
    expect(r.map((x) => x.id)).toEqual([3, 2, 1]);
    expect(r.map((x) => x.motivo)).toEqual(["diferencias", "vende", "hace"]);
  });
  it("lo contado hace pocos días queda al final", () => {
    const r = paraContarHoy([d(1, { contadoEn: hace(2), vendido30: 30 }), d(2, { contadoEn: hace(20) })], 1, ahora, inicioHoy);
    expect(r[0].id).toBe(2);
  });
  it("lo contado hoy sigue en la lista, tildado, y ocupa su lugar", () => {
    const hoy = new Date(ahora - 3_600_000).toISOString();
    const r = paraContarHoy([d(1, { contadoEn: hoy }), d(2, { contadoEn: null }), d(3, { contadoEn: null })], 2, ahora, inicioHoy);
    expect(r).toEqual([
      { id: 1, motivo: "hace", dias: 0, hoy: true },
      { id: 2, motivo: "nunca", dias: null, hoy: false },
    ]);
  });
  it("si se contó más de lo pedido, no propone otros", () => {
    const hoy = new Date(ahora - 3_600_000).toISOString();
    expect(paraContarHoy([d(1, { contadoEn: hoy }), d(2, { contadoEn: hoy }), d(3)], 1, ahora, inicioHoy)).toHaveLength(1);
  });
  it("textos", () => {
    expect(textoMotivo("hace", 12)).toBe("se contó hace 12 días");
    expect(textoMotivo("nunca", null)).toBe("nunca se contó");
  });
});
