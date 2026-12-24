"use server";

import { refresh } from "next/cache";
import type { CobroDeEncargo, ItemVenta } from "@/app/(sitio)/comerciante/acciones";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { cancelarOrden, comercioParaMP, crearOrdenQR, desconectar, ErrorMP, mpListo } from "@/lib/mercadopago/api";
import { actualizarCobro, anotarDevueltaAparte, devolverCobro, devolverParte } from "@/lib/mercadopago/cobros";
import { medioDeVenta, nuevaReferencia, type EstadoCobro } from "@/lib/mercadopago/piezas";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/tipos";

// Lo que se está vendiendo, para registrar la venta cuando se paga.
export type DetalleCobro = { items: ItemVenta[]; cliente: number | null; absorbido?: number; lista?: number | null; encargo?: CobroDeEncargo | null };

const NO_DEVOLVIO = "Mercado Pago todavía no pudo devolver la plata. Fijate que haya saldo en la cuenta del comercio y probá de nuevo, o devolvela desde la app de Mercado Pago.";

async function vendedor(comercioId: number) {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.comercio.id !== comercioId || !puede(r.acceso, "vender")) return null;
  return r.acceso;
}

// Crea el QR con el monto de la venta en la cuenta de Mercado Pago del comercio.
export async function crearCobroQR(comercioId: number, monto: number, detalle: DetalleCobro): Promise<{ id?: number; qr?: string; error?: string }> {
  const a = await vendedor(comercioId);
  if (!a) return { error: "No tenés permiso para cobrar en este comercio." };
  if (!mpListo()) return { error: "El cobro con Mercado Pago todavía no está habilitado en VeciRed." };
  const total = Math.round(monto * 100) / 100;
  if (!Number.isFinite(total) || total <= 0) return { error: "El monto tiene que ser mayor a cero." };
  if (total > 10_000_000) return { error: "El monto es demasiado alto para un QR." };
  const db = supabaseAdmin()!;
  const { data: cuenta } = await db.from("mp_cuentas").select("comercio_id").eq("comercio_id", comercioId).maybeSingle();
  if (!cuenta) return { error: "Este comercio todavía no conectó su cuenta de Mercado Pago." };

  const referencia = nuevaReferencia(comercioId);
  const { data: cobro, error } = await db
    .from("mp_cobros")
    .insert({ comercio_id: comercioId, referencia, monto: total, detalle: detalle as unknown as Json, autor_id: a.usuario.id })
    .select("id")
    .single();
  if (error || !cobro) return { error: "No pudimos preparar el cobro. Probá de nuevo." };
  try {
    const cant = detalle.items.reduce((t, i) => t + (Number.isInteger(i.cantidad) ? i.cantidad : 1), 0);
    const o = await crearOrdenQR(await comercioParaMP(a.comercio), total, referencia, `${a.comercio.nombre}: ${cant} ${cant === 1 ? "producto" : "productos"}`);
    await db.from("mp_cobros").update({ orden_id: o.orden }).eq("id", cobro.id);
    return { id: cobro.id, qr: o.qr };
  } catch (e) {
    await db.from("mp_cobros").update({ estado: "cancelado" }).eq("id", cobro.id);
    if (e instanceof ErrorMP && e.estado === 401) return { error: "Mercado Pago rechazó la conexión del comercio. El dueño tiene que volver a conectarla en “Cobros con Mercado Pago”." };
    return { error: "Mercado Pago no pudo crear el QR. Probá de nuevo o cobrá con otro medio." };
  }
}

// Cómo va un cobro. Si se pagó, dice con qué medio queda la venta.
export async function estadoCobro(comercioId: number, id: number): Promise<{ estado?: EstadoCobro; medio?: "debito" | "credito" | "qr"; error?: string }> {
  if (!(await vendedor(comercioId))) return { error: "No tenés permiso para cobrar en este comercio." };
  const { data: propio } = await supabaseAdmin()!.from("mp_cobros").select("comercio_id").eq("id", id).maybeSingle();
  if (propio?.comercio_id !== comercioId) return { error: "No encontramos ese cobro." };
  try {
    const c = await actualizarCobro(id);
    if (!c) return { error: "No encontramos ese cobro." };
    return { estado: c.estado, medio: medioDeVenta(c.medio) };
  } catch {
    return { estado: "creado" }; // sin respuesta de Mercado Pago: se vuelve a preguntar
  }
}

export async function cancelarCobro(comercioId: number, id: number): Promise<{ pagado?: boolean; error?: string }> {
  if (!(await vendedor(comercioId))) return { error: "No tenés permiso para cobrar en este comercio." };
  const db = supabaseAdmin()!;
  const { data: c } = await db.from("mp_cobros").select("comercio_id, orden_id, estado").eq("id", id).maybeSingle();
  if (c?.comercio_id !== comercioId) return { error: "No encontramos ese cobro." };
  // Justo antes de cancelar, puede haberse pagado.
  const ahora = await actualizarCobro(id).catch(() => null);
  if (ahora?.estado === "pagado") return { pagado: true };
  if (c.orden_id && ahora?.estado !== "vencido" && ahora?.estado !== "cancelado") {
    try {
      await cancelarOrden(comercioId, c.orden_id);
    } catch {
      // No se dejó cancelar: lo más probable es que lo estén pagando.
      const despues = await actualizarCobro(id).catch(() => null);
      if (despues?.estado === "pagado") return { pagado: true };
      if (!despues || despues.estado === "creado") return { error: "Mercado Pago no lo dejó cancelar. Fijate si el cliente está pagando y probá de nuevo." };
    }
  }
  await db.from("mp_cobros").update({ estado: "cancelado" }).eq("id", id).eq("estado", "creado");
  return {};
}

// La venta se anuló pero la plata no volvió: reintenta devolverla, o anota que
// el comercio ya se la dio por otro lado.
export async function resolverDevolucion(comercioId: number, id: number, como: "mp" | "aparte"): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.comercio.id !== comercioId || !puede(r.acceso, "productos")) return { error: "Lo tiene que resolver el dueño o un encargado." };
  const db = supabaseAdmin()!;
  const { data: c } = await db.from("mp_cobros").select("comercio_id, venta_id").eq("id", id).maybeSingle();
  if (c?.comercio_id !== comercioId || !c.venta_id) return { error: "No encontramos ese cobro." };
  const { data: v } = await db.from("ventas").select("anulada_en").eq("id", c.venta_id).maybeSingle();
  if (!v?.anulada_en) return { error: "Esa venta no está anulada." };
  if (como === "aparte") await anotarDevueltaAparte(id);
  else if (!(await devolverCobro(id))) return { error: NO_DEVOLVIO };
  refresh();
  return {};
}

// Lo mismo para la devolución de productos sueltos.
export async function resolverParte(comercioId: number, id: number, como: "mp" | "aparte"): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.comercio.id !== comercioId || !puede(r.acceso, "productos")) return { error: "Lo tiene que resolver el dueño o un encargado." };
  const db = supabaseAdmin()!;
  const { data: d } = await db.from("devoluciones").select("comercio_id").eq("id", id).maybeSingle();
  if (d?.comercio_id !== comercioId) return { error: "No encontramos esa devolución." };
  if (como === "aparte") await db.from("devoluciones").update({ mp_estado: "aparte" }).eq("id", id).eq("mp_estado", "pendiente");
  else if (!(await devolverParte(id))) return { error: NO_DEVOLVIO };
  refresh();
  return {};
}

// El dueño desconecta su cuenta: VeciRed deja de poder cobrar con ella.
export async function desconectarMP(): Promise<{ error?: string }> {
  const r = await accesoPanel();
  if ("falta" in r || r.acceso.rol !== "dueno") return { error: "Solo el dueño puede desconectar Mercado Pago." };
  const { data: vivos } = await supabaseAdmin()!.from("pagos_reserva").select("id").eq("comercio_id", r.acceso.comercio.id).in("estado", ["creando", "retenido", "cobrando", "por_soltar"]).limit(1);
  if (vivos?.length) return { error: "Hay reservas pagadas online sin retirar. Vas a poder desconectarla cuando se terminen." };
  await desconectar(r.acceso.comercio.id);
  refresh();
  return {};
}
