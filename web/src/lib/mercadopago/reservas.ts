import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Tabla } from "@/lib/supabase/tipos";
import { cobrarRetenida, devolverOrden, ErrorMP, leerRetenida, retenerTarjeta, soltarRetenida } from "./api";
import { estadoRetenida } from "./piezas";

// Pago online de reservas con la plata retenida (supabase/67_pago_retenido.sql).
// La base decide qué se puede; acá se habla con Mercado Pago y se le cuenta
// a la base cómo salió. Ante la duda (sin respuesta) no se da nada por hecho.

type Pago = Tabla<"pagos_reserva">;
const VIVOS: Pago["estado"][] = ["retenido", "cobrando", "por_soltar"];

export async function pagarReserva(reserva: number, usuario: { id: string; mail: string }, tarjeta: { token: string; marca: string }): Promise<{ error?: string }> {
  const db = supabaseAdmin()!;
  const { data, error } = await db.rpc("preparar_pago_reserva", { p_reserva: reserva, p_comprador: usuario.id });
  if (error || !data) return { error: error?.code === "P0001" ? error.message : "No pudimos preparar el pago. Probá de nuevo en un rato." };
  const g = data as Pago;
  let orden;
  try {
    orden = await retenerTarjeta(g.comercio_id, { referencia: g.referencia, monto: Number(g.monto), tarjeta: tarjeta.token, marca: tarjeta.marca, mail: usuario.mail });
  } catch (e) {
    // Rechazada: se puede volver a intentar ya. Sin respuesta: queda en
    // "creando" 5 minutos, por si la retención llegó a hacerse (nunca se cobra).
    if (e instanceof ErrorMP && e.estado < 500) {
      await db.from("pagos_reserva").update({ estado: "rechazado", cerrado_en: new Date().toISOString() }).eq("id", g.id).eq("estado", "creando");
      if (e.estado === 401 || e.estado === 403) return { error: "El comercio tiene que volver a conectar su Mercado Pago. Mientras tanto, pagá en el local." };
      return { error: "La tarjeta no aceptó el pago y no se te cobró nada. Probá con otra tarjeta de crédito o pagá en el local." };
    }
    console.error("[mercadopago] retener sin respuesta", g.id, e);
    return { error: "Mercado Pago no respondió. No se te cobró nada: esperá 5 minutos y probá de nuevo, o pagá en el local." };
  }
  if (estadoRetenida(orden) !== "retenida") {
    // Cualquier otra cosa (en revisión, por ejemplo) no sirve: se cancela.
    await db.from("pagos_reserva").update({ orden_id: orden.id, estado: "por_soltar", nota: `${orden.status} / ${orden.status_detail}` }).eq("id", g.id);
    await revisarPago(g.id);
    return { error: "La tarjeta no permitió reservar el monto. Probá con otra tarjeta de crédito o pagá en el local." };
  }
  const { data: ok, error: e2 } = await db.rpc("anotar_retencion", { p_pago: g.id, p_orden: orden.id });
  if (e2 || !ok) {
    if (e2) await db.from("pagos_reserva").update({ orden_id: orden.id, estado: "por_soltar" }).eq("id", g.id).eq("estado", "creando");
    await revisarPago(g.id);
    return { error: "La reserva cambió mientras pagabas, así que cancelamos el pago. Miralo en Mis reservas." };
  }
  return {};
}

// El comercio puso el código correcto: se cobra y recién ahí queda retirada.
export async function cobrarReserva(reserva: number): Promise<{ error?: string }> {
  const db = supabaseAdmin();
  const { data: g } = db ? await db.from("pagos_reserva").select("*").contains("reservas", [reserva]).eq("estado", "cobrando").maybeSingle() : { data: null };
  if (!g?.orden_id) return { error: "No encontramos el pago online de esta reserva. No la entregues todavía." };
  let motivo = "";
  try {
    await cobrarRetenida(g.comercio_id, g.orden_id);
  } catch (e) {
    motivo = e instanceof Error ? e.message : String(e); // puede haberse cobrado igual: lo dice la orden
  }
  const fin = await revisarPago(g.id, motivo);
  if (fin === "cobrado") return {};
  if (fin === "soltado") return { error: "No se pudo cobrar la tarjeta: la retención ya no está. Cobrale en el local y volvé a poner el código." };
  return { error: "Mercado Pago no confirmó el cobro. No entregues todavía: volvé a poner el código en un minuto." };
}

// Mira cómo está la orden en Mercado Pago y deja la base igual. Devuelve el
// estado final, o null si todavía no se sabe.
export async function revisarPago(id: number, motivo = ""): Promise<Pago["estado"] | null> {
  const db = supabaseAdmin();
  if (!db) return null;
  const { data: g } = await db.from("pagos_reserva").select("*").eq("id", id).maybeSingle();
  if (!g?.orden_id || !VIVOS.includes(g.estado)) return g?.estado ?? null;
  try {
    let e = estadoRetenida(await leerRetenida(g.comercio_id, g.orden_id));

    if (g.estado === "por_soltar" && (e === "retenida" || e === "en_proceso")) {
      await soltarRetenida(g.comercio_id, g.orden_id);
      e = estadoRetenida(await leerRetenida(g.comercio_id, g.orden_id));
    }

    if (e === "cobrada") {
      if (g.codigo_ok_en) {
        const { error } = await db.rpc("terminar_cobro", { p_pago: g.id, p_cobrado: true });
        return error ? null : "cobrado";
      }
      // Cobrada sin que el cliente diera el código: se le devuelve.
      let devuelto = false;
      try {
        // Recién cobrada, Mercado Pago tarda unos segundos en dejar devolverla.
        await devolverOrden(g.comercio_id, g.orden_id).catch(async () => {
          await new Promise((r) => setTimeout(r, 8_000));
          await devolverOrden(g.comercio_id, g.orden_id!);
        });
        devuelto = estadoRetenida(await leerRetenida(g.comercio_id, g.orden_id)) === "devuelta";
      } catch (x) {
        console.error("[mercadopago] no se pudo devolver un cobro sin código", g.id, x);
      }
      await db.rpc("anotar_cobro_indebido", { p_pago: g.id, p_devuelto: devuelto });
      return devuelto ? "devuelto" : null;
    }

    if (e === "devuelta" && !g.codigo_ok_en) {
      await db.rpc("anotar_cobro_indebido", { p_pago: g.id, p_devuelto: true });
      return "devuelto";
    }

    if (e === "suelta" || e === "devuelta") {
      if (g.codigo_ok_en) await db.rpc("terminar_cobro", { p_pago: g.id, p_cobrado: false, p_nota: motivo || "La retención ya no estaba" });
      else {
        await db.from("pagos_reserva").update({ estado: "soltado", cerrado_en: new Date().toISOString() }).eq("id", g.id).in("estado", ["retenido", "por_soltar"]);
        await db.from("reservas").update({ medio_pago: "local" }).in("id", g.reservas).eq("estado", "aceptada");
      }
      return "soltado";
    }
  } catch (e) {
    console.error("[mercadopago] revisar pago", g.id, e instanceof ErrorMP ? e.datos : e);
  }
  return null;
}

// Después de cancelar o cerrar reservas: suelta lo que haya quedado pendiente.
export async function soltarDeReservas(reservas: number[]) {
  const db = supabaseAdmin();
  if (!db || !reservas.length) return;
  const { data } = await db.from("pagos_reserva").select("id").overlaps("reservas", reservas).eq("estado", "por_soltar");
  for (const g of data ?? []) await revisarPago(g.id);
}

// La revisión general (una tarea automática): suelta, termina y controla que
// nadie haya cobrado sin el código.
export async function revisarPagos() {
  const db = supabaseAdmin();
  if (!db) return { revisados: 0 };
  const { data } = await db.from("pagos_reserva").select("id").in("estado", VIVOS).order("id").limit(300);
  for (const g of data ?? []) await revisarPago(g.id);
  return { revisados: data?.length ?? 0 };
}
