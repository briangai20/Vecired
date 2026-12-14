import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { leerOrden } from "./api";
import { estadoDeOrden } from "./piezas";

// Pregunta a Mercado Pago cómo está la orden de un cobro y lo anota. Lo usan
// la pantalla del mostrador (mientras espera) y los avisos de Mercado Pago.
export async function actualizarCobro(id: number) {
  const db = supabaseAdmin();
  if (!db) return null;
  const { data: c } = await db.from("mp_cobros").select("id, comercio_id, orden_id, estado, medio, venta_id").eq("id", id).maybeSingle();
  if (!c) return null;
  if (c.estado !== "creado" || !c.orden_id) return c;
  const o = await leerOrden(c.comercio_id, c.orden_id);
  if (!o) return c;
  const estado = estadoDeOrden(o.status);
  if (estado === "creado") return c;
  const cambios = { estado, pago_id: o.pago, medio: o.medio, ...(estado === "pagado" ? { pagado_en: new Date().toISOString() } : {}) };
  // Solo si sigue "creado": dos avisos a la vez no lo pisan.
  await db.from("mp_cobros").update(cambios).eq("id", id).eq("estado", "creado");
  return { ...c, ...cambios };
}
