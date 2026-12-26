import { describe, expect, it } from "vitest";
import { aPagar, cuentasProveedores, resumenDeudas, textoVence, type Movimiento } from "./deudas";

const compra = (id: number, total: number, vence: string | null, x: object = {}) => ({ id, proveedor_id: 1, total, total_factura: null, fecha: null, creada_en: `2026-12-0${id}T15:00:00Z`, pago: "cuenta_corriente", vence_pago: vence, ...x });
const mov = (id: number, monto: number, x: Partial<Movimiento> = {}): Movimiento => ({ id, proveedor_id: 1, tipo: "pago", monto, medio_pago: "efectivo", compra_id: null, deuda_id: null, vence: null, nota: null, creado_en: "2026-12-10T15:00:00Z", ...x });
const faltan = (c: ReturnType<typeof cuentasProveedores>) => c.map((x) => x.deudas.map((d) => [d.clave, d.falta]));

describe("deudas con proveedores", () => {
  it("queda a pagar lo de cuenta corriente y lo que tiene fecha, no lo de contado", () => {
    expect(aPagar({ pago: "cuenta_corriente", vence_pago: null })).toBe(true);
    expect(aPagar({ pago: "cheque", vence_pago: "2026-12-30" })).toBe(true);
    expect(aPagar({ pago: null, vence_pago: "2026-12-30" })).toBe(true);
    expect(aPagar({ pago: "contado", vence_pago: "2026-12-30" })).toBe(false);
    expect(aPagar({ pago: "transferencia", vence_pago: null })).toBe(false);
    expect(aPagar({ pago: null, vence_pago: null })).toBe(false);
  });
  it("un pago suelto cubre primero lo que vence antes", () => {
    const c = [compra(1, 1000, null), compra(2, 500, "2026-12-30"), compra(3, 700, "2026-12-20")];
    expect(faltan(cuentasProveedores(c, [mov(1, 900)]))).toEqual([[["c2", 300], ["c1", 1000]]]);
  });
  it("un pago para una compra va a esa, y lo que sobra a las otras", () => {
    const c = [compra(1, 1000, "2026-12-20"), compra(2, 500, "2026-12-30")];
    expect(faltan(cuentasProveedores(c, [mov(1, 200, { compra_id: 2 })]))).toEqual([[["c1", 1000], ["c2", 300]]]);
    expect(faltan(cuentasProveedores(c, [mov(1, 600, { compra_id: 2 })]))).toEqual([[["c1", 900]]]);
  });
  it("usa el total de la factura, suma deudas de antes y no pierde centavos", () => {
    const r = cuentasProveedores([compra(1, 100, null, { total_factura: "121.10" })], [mov(5, 0.2, { tipo: "deuda", medio_pago: null }), mov(6, 121.2)]);
    expect(r).toMatchObject([{ saldo: 0.1, deudas: [{ falta: 0.1 }] }]);
  });
  it("separa por proveedor, esconde los que están en cero y ordena por urgencia", () => {
    const r = cuentasProveedores([compra(1, 100, "2027-01-20"), compra(2, 50, "2026-12-27", { proveedor_id: 2 }), compra(3, 80, null, { proveedor_id: null })], [mov(1, 80, { proveedor_id: null })]);
    expect(r.map((c) => c.proveedor)).toEqual([2, 1]);
  });
  it("si se corrigió la compra después de pagarla, queda a favor", () => {
    expect(cuentasProveedores([compra(1, 100, null)], [mov(1, 150)])).toMatchObject([{ saldo: -50, deudas: [] }]);
  });
  it("suma lo vencido y lo de esta semana", () => {
    const r = cuentasProveedores([compra(1, 100, "2026-12-25"), compra(2, 50, "2026-12-26"), compra(3, 70, "2027-01-02"), compra(4, 30, "2027-01-03")], []);
    expect(resumenDeudas(r, "2026-12-26")).toEqual({ total: 250, vencido: 100, vencidas: 1, semana: 120, enSemana: 2 });
  });
  it("dice cuándo vence", () => {
    const t = (v: string | null) => textoVence(v, "2026-12-26").t;
    expect([t(null), t("2026-12-25"), t("2026-12-20"), t("2026-12-26"), t("2026-12-27"), t("2026-12-30"), t("2027-01-20")]).toEqual(["Sin fecha de pago", "Venció ayer", "Venció hace 6 días", "Vence hoy", "Vence mañana", "Vence en 4 días", "Vence el 20/1/2027"]);
  });
});
