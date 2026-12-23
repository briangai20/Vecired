import { beforeEach, describe, expect, it, vi } from "vitest";
import { estadoRetenida } from "./piezas";

vi.mock("server-only", () => ({}));

// Mercado Pago y la base de mentira: se controla qué se pide y qué se anota.
const mp = vi.hoisted(() => ({ estado: "retenida", caido: false, llamadas: [] as string[] }));
const base = vi.hoisted(() => ({ pago: {} as Record<string, unknown>, rpcs: [] as [string, unknown][] }));

vi.mock("./api", () => {
  const orden = () => ({ retenida: { status: "action_required", status_detail: "waiting_capture" }, cobrada: { status: "processed", status_detail: "accredited" }, suelta: { status: "canceled" }, devuelta: { status: "refunded" } })[mp.estado];
  const accion = (nombre: string, desde: string, hasta: string) => async () => {
    mp.llamadas.push(nombre);
    if (mp.caido) throw new Error("sin respuesta");
    if (mp.estado !== desde) throw new Error("no se puede");
    mp.estado = hasta;
  };
  return {
    ErrorMP: class extends Error {},
    leerRetenida: async () => {
      if (mp.caido) throw new Error("sin respuesta");
      return orden();
    },
    cobrarRetenida: accion("cobrar", "retenida", "cobrada"),
    soltarRetenida: accion("soltar", "retenida", "suelta"),
    devolverOrden: accion("devolver", "cobrada", "devuelta"),
    retenerTarjeta: vi.fn(),
  };
});
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: () => {
      const q: Record<string, unknown> = { maybeSingle: async () => ({ data: base.pago }) };
      for (const m of ["select", "eq", "in", "contains"]) q[m] = () => q;
      q.update = (c: object) => (Object.assign(base.pago, c), q);
      return q;
    },
    rpc: async (nombre: string, datos: unknown) => (base.rpcs.push([nombre, datos]), { error: null }),
  }),
}));

import { cobrarReserva, revisarPago } from "./reservas";

beforeEach(() => {
  Object.assign(mp, { estado: "retenida", caido: false, llamadas: [] });
  base.rpcs = [];
  base.pago = { id: 1, comercio_id: 3, orden_id: "ORD1", reservas: [7], estado: "retenido", codigo_ok_en: null };
});
const conCodigo = () => Object.assign(base.pago, { estado: "cobrando", codigo_ok_en: "2026-12-23T12:00:00Z" });

describe("pago retenido de una reserva", () => {
  it("entiende los estados de Mercado Pago", () => {
    expect(estadoRetenida({ status: "action_required", status_detail: "waiting_capture" })).toBe("retenida");
    expect(estadoRetenida({ status: "processed", status_detail: "accredited" })).toBe("cobrada");
    expect(estadoRetenida({ status: "processed", status_detail: "partially_refunded" })).toBe("cobrada");
    expect(estadoRetenida({ status: "refunded" })).toBe("devuelta");
    expect(estadoRetenida({ status: "canceled" })).toBe("suelta");
    expect(estadoRetenida({ status: "action_required", status_detail: "pending_challenge" })).toBe("en_proceso");
  });

  it("con el código, cobra y queda retirada", async () => {
    conCodigo();
    expect(await cobrarReserva(7)).toEqual({});
    expect(base.rpcs).toEqual([["terminar_cobro", { p_pago: 1, p_cobrado: true }]]);
  });

  it("si ya se había cobrado en un intento cortado, no falla", async () => {
    conCodigo();
    mp.estado = "cobrada";
    expect(await cobrarReserva(7)).toEqual({});
  });

  it("si la retención venció, no la da por cobrada", async () => {
    conCodigo();
    mp.estado = "suelta";
    expect((await cobrarReserva(7)).error).toContain("Cobrale en el local");
    expect(base.rpcs[0]).toMatchObject(["terminar_cobro", { p_cobrado: false }]);
  });

  it("sin respuesta de Mercado Pago no anota nada y pide esperar", async () => {
    conCodigo();
    mp.caido = true;
    expect((await cobrarReserva(7)).error).toContain("No entregues todavía");
    expect(base.rpcs).toEqual([]);
  });

  it("si la reserva se cayó, suelta la plata y no la cobra", async () => {
    base.pago.estado = "por_soltar";
    expect(await revisarPago(1)).toBe("soltado");
    expect(mp.llamadas).toEqual(["soltar"]);
  });

  it("si el comercio cobró sin el código, se devuelve", async () => {
    mp.estado = "cobrada";
    expect(await revisarPago(1)).toBe("devuelto");
    expect(mp.llamadas).toEqual(["devolver"]);
    expect(base.rpcs).toEqual([["anotar_cobro_indebido", { p_pago: 1, p_devuelto: true }]]);
  });

  it("mientras espera el retiro, no toca la retención", async () => {
    expect(await revisarPago(1)).toBeNull();
    expect(mp.llamadas).toEqual([]);
  });
});
