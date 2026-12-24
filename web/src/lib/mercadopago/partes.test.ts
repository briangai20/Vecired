import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

// Mercado Pago y la base de mentira, para devolver productos sueltos.
const mp = vi.hoisted(() => ({ reembolsos: [] as { id: string; amount: string; status: string }[], claves: [] as string[], fallas: 0 }));
const base = vi.hoisted(() => ({ dev: {} as Record<string, unknown>, anotados: [] as { mp_reembolso: string }[] }));

vi.mock("./api", () => ({
  reembolsosDe: async () => ({ pago: "PAY1", reembolsos: [...mp.reembolsos] }),
  devolverParteOrden: async (_c: number, _o: string, _p: string, monto: number, clave: string) => {
    if (mp.fallas-- > 0) throw new Error("422");
    // La misma clave no devuelve dos veces.
    if (!mp.claves.includes(clave)) {
      mp.claves.push(clave);
      mp.reembolsos.push({ id: `REF${mp.reembolsos.length + 1}`, amount: monto.toFixed(2), status: "processed" });
    }
    return [...mp.reembolsos];
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  supabaseAdmin: () => ({
    from: (tabla: string) => {
      const q: Record<string, unknown> = {
        maybeSingle: async () => ({ data: tabla === "devoluciones" ? { ...base.dev } : { orden_id: "ORD1" } }),
        not: async () => ({ data: base.anotados }),
      };
      for (const m of ["select", "eq", "in"]) q[m] = () => q;
      q.update = (c: object) => (Object.assign(base.dev, c), q);
      return q;
    },
  }),
}));

import { devolverParte } from "./cobros";

beforeEach(() => {
  Object.assign(mp, { reembolsos: [], claves: [], fallas: 0 });
  base.dev = { comercio_id: 3, venta_id: 9, mp_estado: "pendiente", mp_monto: 1300 };
  base.anotados = [];
});

describe("devolver productos sueltos por Mercado Pago", () => {
  it("devuelve la parte y anota el número", async () => {
    expect(await devolverParte(7, 0)).toBe(true);
    expect(base.dev).toMatchObject({ mp_estado: "devuelta", mp_reembolso: "REF1" });
    expect(await devolverParte(7, 0)).toBe(true);
    expect(mp.reembolsos).toHaveLength(1);
  });
  it("si recién se cobró, prueba otra vez con la misma clave", async () => {
    mp.fallas = 1;
    expect(await devolverParte(7, 0)).toBe(true);
    expect(mp.claves).toEqual(["vrdev-7"]);
  });
  it("si no se pudo, queda pendiente para reintentar", async () => {
    mp.fallas = 2;
    expect(await devolverParte(7, 0)).toBe(false);
    expect(base.dev.mp_estado).toBe("pendiente");
  });
  it("si ya había salido y no se llegó a anotar, no la pide de nuevo", async () => {
    mp.reembolsos = [{ id: "REF9", amount: "1300.00", status: "processed" }];
    expect(await devolverParte(7, 0)).toBe(true);
    expect(base.dev.mp_reembolso).toBe("REF9");
    expect(mp.claves).toHaveLength(0);
  });
  it("otra devolución anterior del mismo monto no cuenta como esta", async () => {
    mp.reembolsos = [{ id: "REF1", amount: "1300.00", status: "processed" }];
    base.anotados = [{ mp_reembolso: "REF1" }];
    expect(await devolverParte(7, 0)).toBe(true);
    expect(base.dev.mp_reembolso).toBe("REF2");
  });
  it("si no era por Mercado Pago, no toca nada", async () => {
    base.dev.mp_estado = null;
    expect(await devolverParte(7, 0)).toBe(false);
    expect(mp.claves).toHaveLength(0);
  });
});
