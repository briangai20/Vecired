import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Mercado Pago y la base de mentira.
const mp = vi.hoisted(() => ({ status: "processed", fallas: 0, caido: false, devoluciones: 0 }));
const base = vi.hoisted(() => ({ cobro: {} as Record<string, unknown> }));

vi.mock("./api", () => ({
  leerOrden: async () => ({ status: mp.status, pago: "PAY1", medio: "account_money" }),
  leerRetenida: async () => {
    if (mp.caido) throw new Error("sin respuesta");
    return { status: mp.status };
  },
  devolverOrden: async () => {
    if (mp.fallas-- > 0) throw new Error("422");
    mp.devoluciones++;
    mp.status = "refunded";
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: () => {
      const q: Record<string, unknown> = { maybeSingle: async () => ({ data: { ...base.cobro } }) };
      for (const m of ["select", "eq"]) q[m] = () => q;
      q.update = (c: object) => (Object.assign(base.cobro, c), q);
      return q;
    },
  }),
}));

import { actualizarCobro, anotarDevueltaAparte, devolverCobro } from "./cobros";
import { devueltaAparte } from "./piezas";

beforeEach(() => {
  Object.assign(mp, { status: "processed", fallas: 0, caido: false, devoluciones: 0 });
  base.cobro = { id: 1, comercio_id: 3, orden_id: "ORD1", estado: "pagado", detalle: { items: [] } };
});

describe("devolver un cobro con QR", () => {
  it("devuelve la plata una sola vez aunque se repita", async () => {
    expect(await devolverCobro(1, 0)).toBe(true);
    expect(base.cobro.estado).toBe("devuelto");
    expect(await devolverCobro(1, 0)).toBe(true);
    expect(mp.devoluciones).toBe(1);
  });
  it("si recién se cobró y Mercado Pago no deja, prueba otra vez", async () => {
    mp.fallas = 1;
    expect(await devolverCobro(1, 0)).toBe(true);
  });
  it("si no se pudo, sigue como pagado para reintentar", async () => {
    mp.fallas = 2;
    expect(await devolverCobro(1, 0)).toBe(false);
    expect(base.cobro.estado).toBe("pagado");
    mp.caido = true;
    expect(await devolverCobro(1, 0)).toBe(false);
    expect(base.cobro.estado).toBe("pagado");
  });
  it("si el comercio ya la devolvió desde Mercado Pago, no la pide de nuevo", async () => {
    mp.status = "refunded";
    expect(await devolverCobro(1, 0)).toBe(true);
    expect(mp.devoluciones).toBe(0);
  });
  it("no devuelve un cobro que nadie pagó", async () => {
    base.cobro.estado = "cancelado";
    expect(await devolverCobro(1, 0)).toBe(false);
    expect(mp.devoluciones).toBe(0);
  });
  it("lo devuelto por otro medio queda anotado sin perder el detalle", async () => {
    await anotarDevueltaAparte(1);
    expect(devueltaAparte(base.cobro.detalle)).toBe(true);
    expect(base.cobro.detalle).toMatchObject({ items: [] });
  });
});

describe("avisos de Mercado Pago", () => {
  it("anota una devolución hecha desde la cuenta del comercio solo cuando se le pide mirar", async () => {
    mp.status = "refunded";
    expect((await actualizarCobro(1))?.estado).toBe("pagado");
    expect((await actualizarCobro(1, { devoluciones: true }))?.estado).toBe("devuelto");
  });
});
