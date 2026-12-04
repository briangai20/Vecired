import { describe, expect, it } from "vitest";
import { deudaDesde, diasDesde, mensajeFiado } from "./fiado";

const m = (monto: number, dia: string) => ({ monto, creado_en: `2026-11-${dia}T15:00:00Z` });

describe("deudaDesde", () => {
  it("sin movimientos no debe nada", () => {
    expect(deudaDesde([])).toBeNull();
  });
  it("los pagos cancelan primero lo más viejo", () => {
    expect(deudaDesde([m(100, "01"), m(50, "05"), m(-100, "10")])).toBe("2026-11-05T15:00:00Z");
  });
  it("un pago parcial deja la deuda en la fecha del fiado más viejo", () => {
    expect(deudaDesde([m(100, "01"), m(50, "05"), m(-60, "10")])).toBe("2026-11-01T15:00:00Z");
  });
  it("si pagó todo no debe", () => {
    expect(deudaDesde([m(100, "01"), m(-100, "02")])).toBeNull();
  });
  it("ordena los movimientos por fecha", () => {
    expect(deudaDesde([m(-100, "10"), m(50, "05"), m(100, "01")])).toBe("2026-11-05T15:00:00Z");
  });
  it("el saldo a favor se usa en los fiados siguientes", () => {
    expect(deudaDesde([m(-100, "01"), m(60, "02")])).toBeNull();
    expect(deudaDesde([m(-100, "01"), m(60, "02"), m(60, "03")])).toBe("2026-11-03T15:00:00Z");
  });
  it("no deja deudas de centavos por redondeo", () => {
    expect(deudaDesde([m(33.33, "01"), m(33.33, "02"), m(33.33, "03"), m(-99.99, "04")])).toBeNull();
    expect(deudaDesde([m(0.1, "01"), m(0.2, "02"), m(-0.3, "03")])).toBeNull();
  });
});

describe("diasDesde", () => {
  it("cuenta días enteros", () => {
    expect(diasDesde("2026-11-01T00:00:00Z", Date.parse("2026-12-01T12:00:00Z"))).toBe(30);
    expect(diasDesde("2026-11-01T00:00:00Z", Date.parse("2026-11-01T23:59:00Z"))).toBe(0);
  });
});

describe("mensajeFiado", () => {
  const base = { nombre: "  Ana María  Pérez ", comercio: "Almacén Don Pepe", saldo: 15000, desde: "2026-11-02T15:00:00Z", dias: 45, alias: "", tono: "amable" as const };
  it("amable: saluda por el primer nombre con el saldo y desde cuándo", () => {
    const t = mensajeFiado(base);
    expect(t.startsWith("¡Hola Ana! ¿Cómo andás? Te escribo de Almacén Don Pepe.")).toBe(true);
    expect(t).toContain("son $ 15.000 desde el 2 de noviembre");
    expect(t).not.toContain("alias");
  });
  it("firme: dice hace cuántos días y agrega el alias", () => {
    const t = mensajeFiado({ ...base, tono: "firme", alias: " pepe.almacen " });
    expect(t).toContain("saldo pendiente de $ 15.000 desde el 2 de noviembre (hace 45 días)");
    expect(t).toContain("el alias es pepe.almacen.");
  });
  it("sin fecha ni días no los menciona", () => {
    const t = mensajeFiado({ ...base, tono: "firme", desde: null, dias: 0 });
    expect(t).not.toContain("desde el");
    expect(t).not.toContain("hace");
  });
});
