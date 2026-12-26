import { diasHasta } from "./vencimientos";

// Cuánto se les debe a los proveedores (supabase/82_deudas_con_proveedores.sql):
// compras a pagar y deudas anotadas a mano, menos los pagos. Un pago para una
// compra va a esa; el resto cubre primero lo que vence antes.

type Compra = { id: number; proveedor_id: number | null; total: number | string; total_factura: number | string | null; comprobante?: string | null; numero?: string | null; remito?: string | null; fecha: string | null; creada_en: string; pago: string | null; vence_pago: string | null };
export type Movimiento = { id: number; proveedor_id: number | null; tipo: "pago" | "deuda"; monto: number | string; medio_pago: string | null; compra_id: number | null; deuda_id: number | null; vence: string | null; nota: string | null; creado_en: string };

export type Deuda = { clave: string; compra?: number; deuda?: number; dia: string; vence: string | null; total: number; falta: number; nota: string | null };
export type CuentaProveedor = { proveedor: number | null; saldo: number; deudas: Deuda[] };

// Igual que compra_a_pagar en la base.
export const aPagar = (c: { pago: string | null; vence_pago: string | null }) => c.pago === "cuenta_corriente" || (!!c.vence_pago && c.pago !== "contado");

const cent = (n: number | string) => Math.round(Number(n) * 100);
const diaAR = (iso: string) => new Date(new Date(iso).getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

// Una cuenta por proveedor con lo que falta pagar de cada cosa: primero a
// quien hay que pagarle antes. Los que están en cero no salen.
export function cuentasProveedores(compras: Compra[], movimientos: Movimiento[]): CuentaProveedor[] {
  const grupos = new Map<number | null, { deudas: (Deuda & { c: number })[]; pagos: Movimiento[] }>();
  const grupo = (id: number | null) => grupos.get(id) ?? grupos.set(id, { deudas: [], pagos: [] }).get(id)!;
  for (const c of compras) {
    const t = cent(c.total_factura ?? c.total);
    if (aPagar(c) && t > 0) grupo(c.proveedor_id).deudas.push({ clave: `c${c.id}`, compra: c.id, dia: c.fecha ?? diaAR(c.creada_en), vence: c.vence_pago, total: t / 100, falta: 0, nota: null, c: t });
  }
  for (const m of movimientos) {
    if (m.tipo === "pago") grupo(m.proveedor_id).pagos.push(m);
    else grupo(m.proveedor_id).deudas.push({ clave: `d${m.id}`, deuda: m.id, dia: diaAR(m.creado_en), vence: m.vence, total: Number(m.monto), falta: 0, nota: m.nota, c: cent(m.monto) });
  }
  const cuentas = [...grupos].map(([proveedor, { deudas, pagos }]) => {
    // Sin fecha de pago: después de lo que vence, de la más vieja a la más nueva.
    deudas.sort((a, b) => (a.vence ?? "9999").localeCompare(b.vence ?? "9999") || a.dia.localeCompare(b.dia) || a.clave.localeCompare(b.clave));
    const saldo = deudas.reduce((t, d) => t + d.c, 0) - pagos.reduce((t, p) => t + cent(p.monto), 0);
    let suelto = 0;
    for (const p of pagos) {
      const d = deudas.find((x) => (p.compra_id != null && x.compra === p.compra_id) || (p.deuda_id != null && x.deuda === p.deuda_id));
      const va = Math.min(d?.c ?? 0, cent(p.monto));
      if (d) d.c -= va;
      suelto += cent(p.monto) - va;
    }
    for (const d of deudas) {
      const va = Math.min(d.c, suelto);
      d.c -= va;
      suelto -= va;
    }
    return { proveedor, saldo: saldo / 100, deudas: deudas.filter((d) => d.c > 0).map(({ c, ...d }) => ({ ...d, falta: c / 100 })) };
  });
  const primero = (c: CuentaProveedor) => c.deudas[0]?.vence ?? "9999";
  return cuentas.filter((c) => c.saldo !== 0).sort((a, b) => primero(a).localeCompare(primero(b)) || b.saldo - a.saldo);
}

const suma = (ds: Deuda[]) => ds.reduce((t, d) => t + cent(d.falta), 0) / 100;

// Los tres números de arriba. "Esta semana": de hoy a los próximos 7 días.
export function resumenDeudas(cuentas: CuentaProveedor[], hoy: string) {
  const ds = cuentas.flatMap((c) => c.deudas);
  const dias = (d: Deuda) => (d.vence ? diasHasta(d.vence, hoy) : null);
  const vencidas = ds.filter((d) => (dias(d) ?? 0) < 0);
  const semana = ds.filter((d) => d.vence && dias(d)! >= 0 && dias(d)! <= 7);
  return { total: suma(ds), vencido: suma(vencidas), vencidas: vencidas.length, semana: suma(semana), enSemana: semana.length };
}

export function textoVence(vence: string | null, hoy: string): { t: string; apuro: "vencida" | "pronto" | null } {
  if (!vence) return { t: "Sin fecha de pago", apuro: null };
  const d = diasHasta(vence, hoy);
  const [, m, dia] = vence.split("-").map(Number);
  if (d < 0) return { t: d === -1 ? "Venció ayer" : `Venció hace ${-d} días`, apuro: "vencida" };
  if (d <= 7) return { t: d === 0 ? "Vence hoy" : d === 1 ? "Vence mañana" : `Vence en ${d} días`, apuro: "pronto" };
  return { t: `Vence el ${dia}/${m}${vence.slice(0, 4) === hoy.slice(0, 4) ? "" : `/${vence.slice(0, 4)}`}`, apuro: null };
}
