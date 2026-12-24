import { describe, expect, it } from "vitest";
import { movimientosLocal, resumenLocal, volvieronLocal } from "./estadisticas";

const item = (cantidad: number, precio_unitario: number, unidad = "unidad") => ({ producto_id: 1, nombre: "Hilo", cantidad, precio_unitario, unidad });
const en = "2026-12-20T15:00:00Z";
const ms = movimientosLocal(
  [
    { id: 1, total: 3000, creada_en: en, cliente_id: 7, items: [item(3, 1000)] },
    { id: 2, total: 500, creada_en: en, cliente_id: 7, items: [item(0.5, 1000, "kg")] },
    { id: 3, total: 1000, creada_en: en, cliente_id: null, items: [item(1, 1000)] },
  ],
  [{ id: 1, total: 1000, creada_en: en, items: [item(1, 1000)] }],
);

describe("ventas del mostrador en Estadísticas", () => {
  it("la devolución resta plata y unidades, pero no cuenta como venta", () => {
    const r = resumenLocal(ms);
    expect(r.ingresos).toBe(3500);
    expect(r.ventas).toBe(3);
    expect(r.cantidades.filter((c) => c.unidad === "unidad").reduce((t, c) => t + c.cantidad, 0)).toBe(3);
    expect(ms[3].items[0].importe).toBe(-1000);
  });
  it("clientes: solo los que se eligieron al cobrar", () => {
    expect(resumenLocal(ms).clientes).toBe(1);
    expect(volvieronLocal(ms)).toBe(1);
  });
});
