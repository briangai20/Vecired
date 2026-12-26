import { plataExacta } from "@/lib/formato";
import { nombreMedio } from "./gestion";

// Una venta se puede pagar con dos medios (supabase/79_dos_medios_y_aviso_reserva.sql):
// monto2 es lo que va con medio2, y con medio_pago va el resto.

export type Parte = { medio: string; monto: number };
type Pagada = { total: number | string; medio_pago: string; medio2?: string | null; monto2?: number | string | null };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Cuánto del total va con cada medio (una parte sola si pagó con uno). */
export function partesPago(v: Pagada): Parte[] {
  const total = Number(v.total);
  if (!v.medio2 || v.monto2 == null) return [{ medio: v.medio_pago, monto: total }];
  const segundo = Number(v.monto2);
  return [
    { medio: v.medio_pago, monto: r2(total - segundo) },
    { medio: v.medio2, monto: segundo },
  ];
}

export const textoPartes = (ps: Parte[]) => (ps.length === 1 ? nombreMedio(ps[0].medio) : ps.map((p) => `${nombreMedio(p.medio)} ${plataExacta(p.monto)}`).join(" + "));
/** "Efectivo", o "Efectivo $ 4.000 + Transferencia $ 7.000". */
export const nombrePago = (v: Pagada) => textoPartes(partesPago(v));

/** Lo que va con el segundo medio si con el primero pone tanto. null: no se puede (nada, o todo, con uno). */
export function restoDe(total: number, primero: string): number | null {
  const n = r2(Number(primero.replace(/\.(?=\d{3}(?!\d))/g, "").replace(",", ".")));
  return Number.isFinite(n) && n > 0 && n < total ? r2(total - n) : null;
}
