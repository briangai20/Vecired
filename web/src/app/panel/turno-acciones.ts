"use server";

import { refresh } from "next/cache";
import { plata } from "@/lib/formato";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { mensajeCodigo } from "@/lib/panel/codigos";
import { textoDiferencia } from "@/lib/panel/turnos";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Turnos por cajero. Alcanza con poder vender: las cuentas y los controles los
// hace la base (supabase/59_turnos_por_cajero.sql).

export type ResultadoTurno = { error?: string; ok?: string; cierre?: number };

async function entrar() {
  const r = await accesoPanel();
  if ("falta" in r) return null;
  return { a: r.acceso, supabase: await supabaseServidor() };
}
const SESION = { error: "Tu sesión venció. Volvé a ingresar." };

function motivo(e: { message: string; code?: string }, que: string) {
  const codigo = mensajeCodigo(e.message);
  if (codigo) return codigo;
  if (e.code === "P0001") return `${e.message}.`;
  console.error(`[turno: ${que}]`, e.code, e.message);
  return `No pudimos ${que}. Probá de nuevo en un rato.`;
}

export async function abrirTurno(cajero: string, fondo: number): Promise<ResultadoTurno> {
  const s = await entrar();
  if (!s) return SESION;
  const { error } = await s.supabase.rpc("abrir_turno", { p_comercio: s.a.comercio.id, p_cajero: String(cajero), p_fondo: Number(fondo) });
  if (error) return { error: motivo(error, "abrir el turno") };
  refresh();
  return { ok: `Turno de ${String(cajero).trim()} abierto.` };
}

export async function cerrarTurno(d: { turno: number; cajero: string; contado: number; deja: number; nota: string; sigue: string }): Promise<ResultadoTurno> {
  const s = await entrar();
  if (!s) return SESION;
  const { data, error } = await s.supabase.rpc("cerrar_turno", { p_turno: Number(d.turno), p_contado: Number(d.contado), p_deja: Number(d.deja), p_nota: String(d.nota ?? ""), p_sigue: String(d.sigue ?? "") });
  if (error) return { error: motivo(error, "cerrar el turno") };
  refresh();
  const c = data?.[0];
  const sigue = String(d.sigue ?? "").trim();
  return {
    ok: `Turno de ${d.cajero} cerrado: ${textoDiferencia(Number(c?.diferencia ?? 0), plata)}.${sigue ? ` Sigue ${sigue} con ${plata(Number(d.deja))}.` : ""}`,
    // El resumen del cierre muestra las ventas en plata: solo para quien ve los números.
    cierre: puede(s.a, "numeros") ? c?.cierre_id : undefined,
  };
}

export async function movimientoTurno(tipo: string, monto: number, concepto: string): Promise<ResultadoTurno> {
  const s = await entrar();
  if (!s) return SESION;
  const { error } = await s.supabase.rpc("movimiento_turno", { p_comercio: s.a.comercio.id, p_tipo: String(tipo), p_monto: Number(monto), p_concepto: String(concepto) });
  if (error) return { error: motivo(error, "anotarlo") };
  refresh();
  return { ok: tipo === "ingreso" ? "Ingreso anotado." : tipo === "retiro" ? "Retiro anotado." : "Gasto anotado." };
}

// Queda en el registro quién abrió el cajón sin una venta (y puede pedir código).
export async function anotarCajon(): Promise<ResultadoTurno> {
  const s = await entrar();
  if (!s) return SESION;
  const { error } = await s.supabase.rpc("anotar_cajon", { p_comercio: s.a.comercio.id });
  return error ? { error: motivo(error, "abrir el cajón") } : {};
}
