import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { actualizarCobro } from "@/lib/mercadopago/cobros";
import { revisarPago } from "@/lib/mercadopago/reservas";
import { firmaValida } from "@/lib/mercadopago/piezas";

// Avisos (webhooks) de Mercado Pago: cuando una orden cambia, se pregunta a
// Mercado Pago cómo quedó (con la clave del comercio) y se anota. No se confía
// en lo que dice el aviso: solo dice qué orden mirar.
export async function POST(req: Request) {
  const url = new URL(req.url);
  let cuerpo: { type?: string; data?: { id?: string | number } } = {};
  try {
    cuerpo = await req.json();
  } catch {
    // Algunos avisos vienen sin cuerpo: alcanza con lo de la dirección.
  }
  const dataId = url.searchParams.get("data.id") ?? (cuerpo.data?.id != null ? String(cuerpo.data.id) : null);
  const tipo = url.searchParams.get("type") ?? cuerpo.type ?? "";

  const secreto = process.env.MP_SECRETO_AVISOS?.trim();
  const firma = req.headers.get("x-signature");
  if (secreto && firma && !firmaValida({ firma, pedido: req.headers.get("x-request-id"), dataId, secreto })) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  // Solo interesan las órdenes (QR y Point). Los demás avisos se aceptan y se ignoran.
  if (!dataId || !/order/i.test(tipo)) return NextResponse.json({ ok: true });
  const db = supabaseAdmin();
  if (!db) return NextResponse.json({ ok: true });
  const { data: cobro } = await db.from("mp_cobros").select("id").eq("orden_id", dataId).maybeSingle();
  if (cobro) {
    try {
      await actualizarCobro(cobro.id, { devoluciones: true });
    } catch (e) {
      console.error("[mercadopago] aviso: no se pudo leer la orden", dataId, e);
      // Que Mercado Pago lo reintente más tarde.
      return NextResponse.json({ ok: false }, { status: 503 });
    }
  }
  // Pago retenido de una reserva: también avisa si lo cobraron sin el código.
  const { data: pago } = cobro ? { data: null } : await db.from("pagos_reserva").select("id").eq("orden_id", dataId).maybeSingle();
  if (pago) await revisarPago(pago.id);
  return NextResponse.json({ ok: true });
}
