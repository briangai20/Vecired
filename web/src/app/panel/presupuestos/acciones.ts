"use server";

import { refresh } from "next/cache";
import type { ItemVenta } from "@/app/(sitio)/comerciante/acciones";
import type { DatosFormPresupuesto } from "@/components/gestion/form-presupuesto";
import { accesoPanel } from "@/lib/panel/acceso";
import { limpiarCantidad } from "@/lib/panel/peso";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Presupuestos: alcanza con poder vender. Los controles los hace la base
// (supabase/69_presupuestos_y_horario_del_equipo.sql).

const SESION = { error: "Tu sesión venció. Volvé a ingresar." };

function motivo(e: { message: string; code?: string }, que: string) {
  if (e.code === "P0001") return `${e.message}.`;
  console.error(`[presupuestos: ${que}]`, e.code, e.message);
  return `No pudimos ${que}. Probá de nuevo en un rato.`;
}

export async function guardarPresupuesto(
  comercioId: number,
  id: number | null,
  d: DatosFormPresupuesto & { cliente: number | null; lista: number | null; medio: string; total: number },
  items: ItemVenta[],
): Promise<{ error?: string; numero?: number }> {
  const r = await accesoPanel();
  if ("falta" in r) return SESION;
  if (r.acceso.comercio.id !== comercioId) return { error: "Cambiaste de local en otra pestaña. Recargá la página." };
  if (!items.length) return { error: "Sumá al menos un producto al presupuesto." };
  const supabase = await supabaseServidor();
  const { data, error } = await supabase.rpc("guardar_presupuesto", {
    p_comercio: comercioId,
    p_id: id,
    p_datos: { nombre: d.nombre, telefono: d.telefono, dias: Math.trunc(Number(d.dias) || 0), nota: d.nota, cliente: d.cliente, lista: d.lista, medio: d.medio, total: Math.round(d.total * 100) / 100 },
    p_items: items.map((i) => ({
      ...(i.producto ? { producto: i.producto } : { nombre: (i.nombre ?? "").slice(0, 200) || "Varios" }),
      cantidad: limpiarCantidad(i.cantidad, 9999),
      precio: i.precio == null || !Number.isFinite(i.precio) ? null : Math.max(0, i.precio),
    })),
  });
  if (error) return { error: motivo(error, "guardar el presupuesto") };
  return { numero: data?.[0]?.numero };
}

export async function cancelarPresupuesto(id: number, cancelar: boolean): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r) return SESION;
  const supabase = await supabaseServidor();
  const { error } = await supabase.rpc("cancelar_presupuesto", { p_id: id, p_cancelar: cancelar });
  if (error) return { error: motivo(error, "cambiar el presupuesto") };
  refresh();
  return {};
}
