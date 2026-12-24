import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/tipos";
import { devolverOrden, devolverParteOrden, leerOrden, leerRetenida, reembolsosDe, type Reembolso } from "./api";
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

// Devuelve por Mercado Pago lo de una devolución de productos sueltos (quedó
// 'pendiente' al anotarla: supabase/68_devolucion_por_mp.sql). Si ya estaba
// hecha en Mercado Pago (se cortó antes de anotarla, o la hizo el comercio
// desde su cuenta), solo la anota.
export async function devolverParte(id: number, espera = 8_000): Promise<boolean> {
  const db = supabaseAdmin();
  if (!db) return false;
  const { data: d } = await db.from("devoluciones").select("comercio_id, venta_id, mp_estado, mp_monto").eq("id", id).maybeSingle();
  if (d?.mp_estado === "devuelta") return true;
  if (d?.mp_estado !== "pendiente" || !d.mp_monto) return false;
  const monto = Number(d.mp_monto);
  const { data: c } = await db.from("mp_cobros").select("orden_id").eq("venta_id", d.venta_id).in("estado", ["pagado", "devuelto"]).maybeSingle();
  if (!c?.orden_id) return false;
  const { data: otras } = await db.from("devoluciones").select("mp_reembolso").eq("venta_id", d.venta_id).not("mp_reembolso", "is", null);
  const anotados = new Set((otras ?? []).map((o) => o.mp_reembolso));
  const mio = (rs: Reembolso[]) => rs.filter((r) => !anotados.has(r.id) && Math.abs(Number(r.amount) - monto) < 0.01).at(-1);
  let hecho: Reembolso | undefined;
  try {
    const antes = await reembolsosDe(d.comercio_id, c.orden_id);
    hecho = mio(antes.reembolsos);
    if (!hecho && antes.pago) {
      const pedir = () => devolverParteOrden(d.comercio_id, c.orden_id!, antes.pago!, monto, `vrdev-${id}`).then(mio);
      // Recién cobrada, Mercado Pago tarda unos segundos en dejar devolverla.
      hecho = await pedir().catch(async () => {
        await new Promise((r) => setTimeout(r, espera));
        return pedir();
      });
    }
  } catch (e) {
    console.error("[mercadopago] no se pudo devolver una parte", id, e);
  }
  if (!hecho) return false;
  await db.from("devoluciones").update({ mp_estado: "devuelta", mp_reembolso: hecho.id }).eq("id", id).eq("mp_estado", "pendiente");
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
