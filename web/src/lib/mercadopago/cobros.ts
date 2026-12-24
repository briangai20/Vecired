import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/tipos";
import { devolverOrden, leerOrden, leerRetenida } from "./api";
import { estadoDeOrden, estadoRetenida } from "./piezas";

// Pregunta a Mercado Pago cómo está la orden de un cobro y lo anota. Lo usan
// la pantalla del mostrador (mientras espera) y los avisos de Mercado Pago.
// Con "devoluciones" también mira los ya pagados, por si el comercio devolvió
// la plata desde su cuenta de Mercado Pago.
export async function actualizarCobro(id: number, { devoluciones = false } = {}) {
  const db = supabaseAdmin();
  if (!db) return null;
  const { data: c } = await db.from("mp_cobros").select("id, comercio_id, orden_id, estado, medio, venta_id").eq("id", id).maybeSingle();
  if (!c) return null;
  if (!c.orden_id) return c;
  if (devoluciones && c.estado === "pagado") {
    const o = await leerOrden(c.comercio_id, c.orden_id);
    if (estadoDeOrden(o?.status) !== "devuelto") return c;
    await db.from("mp_cobros").update({ estado: "devuelto" }).eq("id", id).eq("estado", "pagado");
    return { ...c, estado: "devuelto" as const };
  }
  if (c.estado !== "creado") return c;
  const o = await leerOrden(c.comercio_id, c.orden_id);
  if (!o) return c;
  const estado = estadoDeOrden(o.status);
  if (estado === "creado") return c;
  const cambios = { estado, pago_id: o.pago, medio: o.medio, ...(estado === "pagado" ? { pagado_en: new Date().toISOString() } : {}) };
  // Solo si sigue "creado": dos avisos a la vez no lo pisan.
  await db.from("mp_cobros").update(cambios).eq("id", id).eq("estado", "creado");
  return { ...c, ...cambios };
}

// Le devuelve al cliente todo lo que pagó. Siempre mira antes cómo está la
// orden: repetirlo no devuelve dos veces. Contesta si quedó devuelta.
export async function devolverCobro(id: number, espera = 8_000): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const { data: c } = await db.from("mp_cobros").select("comercio_id, orden_id, estado").eq("id", id).maybeSingle();
  if (c?.estado === "devuelto") return true;
  if (c?.estado !== "pagado" || !c.orden_id) return false;
  const { comercio_id, orden_id } = c;
  const devuelta = async () => estadoRetenida(await leerRetenida(comercio_id, orden_id)) === "devuelta";
  try {
    let lista = await devuelta();
    // Recién cobrada, Mercado Pago tarda unos segundos en dejar devolverla.
    for (let intento = 0; !lista && intento < 2; intento++) {
      if (intento) await new Promise((r) => setTimeout(r, espera));
      await devolverOrden(comercio_id, orden_id).catch(() => {});
      lista = await devuelta();
    }
    if (!lista) return false;
  } catch (e) {
    console.error("[mercadopago] no se pudo devolver el cobro", id, e);
    return false;
  }
  await db.from("mp_cobros").update({ estado: "devuelto" }).eq("id", id).eq("estado", "pagado");
  return true;
}

// El comercio le dio la plata al cliente por otro lado (efectivo, transferencia):
// queda anotado para no volver a pedirla.
export async function anotarDevueltaAparte(id: number) {
  const db = supabaseAdmin();
  if (!db) return;
  const { data: c } = await db.from("mp_cobros").select("detalle").eq("id", id).maybeSingle();
  if (!c) return;
  await db.from("mp_cobros").update({ detalle: { ...(c.detalle as Record<string, Json>), devuelta_aparte: true } }).eq("id", id);
}
