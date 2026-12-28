import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { configARCA, consultarComprobante, ErrorARCA, pedirCAE, ultimoComprobante } from "./api";
import type { Desglose } from "./iva";
import { esNotaCredito, fechaARCA } from "./piezas";

// Pide el CAE de una factura ya cargada como "pendiente" (ver facturas en
// supabase/47_facturas_arca.sql).
//
// El número lo da ARCA: es el último autorizado + 1. Si dos piden a la vez,
// ARCA rechaza al segundo (código 10016) y se prueba con el siguiente. Si ARCA
// no contesta después de mandar el pedido, la factura queda pendiente con su
// número: al reintentar, primero se pregunta si ese número quedó autorizado,
// así nunca se hace dos veces.
export async function emitirFactura(id: number): Promise<{ ok: true } | { error: string }> {
  const db = supabaseAdmin();
  const conf = configARCA();
  if (!db || !conf) return { error: "La factura electrónica todavía no está habilitada en VeciRed." };
  const { data: f } = await db.from("facturas").select("*").eq("id", id).maybeSingle();
  if (!f) return { error: "No encontramos esa factura." };
  if (f.estado === "emitida") return { ok: true };
  if (f.estado === "rechazada") return { error: f.error ?? "ARCA rechazó esa factura." };
  if (f.entorno !== conf.entorno) return { error: "Esta factura se preparó en el modo de prueba de ARCA y ya no se puede emitir." };

  let asociado;
  if (esNotaCredito(f.tipo)) {
    const { data: o } = f.asociada_id ? await db.from("facturas").select("tipo, punto_venta, numero, cuit_emisor, fecha, estado").eq("id", f.asociada_id).maybeSingle() : { data: null };
    if (!o || o.estado !== "emitida" || !o.numero) return { error: "La nota de crédito necesita la factura original emitida." };
    asociado = { tipo: o.tipo, ptoVta: o.punto_venta, numero: o.numero, cuit: o.cuit_emisor, fecha: o.fecha.replace(/-/g, "") };
  }

  const marcarEmitida = (numero: number, cae: string, vence: string | null, fecha: string) =>
    db.from("facturas").update({ numero, cae, cae_vence: vence, fecha, estado: "emitida", error: null, emitida_en: new Date().toISOString() }).eq("id", id);

  try {
    // Quedó a mitad de camino: ¿ARCA lo autorizó?
    if (f.numero) {
      const ya = await consultarComprobante(f.cuit_emisor, f.punto_venta, f.tipo, f.numero);
      if (ya && Math.abs(ya.total - Number(f.total)) < 0.01) {
        await marcarEmitida(f.numero, ya.cae, ya.vence, f.fecha);
        return { ok: true };
      }
      await db.from("facturas").update({ numero: null }).eq("id", id);
    }

    for (let intento = 0; intento < 3; intento++) {
      const numero = (await ultimoComprobante(f.cuit_emisor, f.punto_venta, f.tipo)) + 1;
      const fecha = fechaARCA(new Date());
      const fechaISO = `${fecha.slice(0, 4)}-${fecha.slice(4, 6)}-${fecha.slice(6)}`;
      const { error: ocupado } = await db.from("facturas").update({ numero, fecha: fechaISO }).eq("id", id);
      if (ocupado) continue; // otra factura de este comercio tomó ese número
      const r = await pedirCAE(f.cuit_emisor, {
        ptoVta: f.punto_venta,
        tipo: f.tipo,
        numero,
        fecha,
        total: Number(f.total),
        docTipo: f.doc_tipo,
        docNro: f.doc_nro,
        condicionReceptor: f.condicion_receptor,
        alicuotas: (f.alicuotas as Desglose[] | null) ?? undefined,
        asociado,
      });
      if (r.aprobado) {
        await marcarEmitida(numero, r.cae, r.vence, fechaISO);
        return { ok: true };
      }
      if (r.codigos.includes("10016")) continue; // alguien usó ese número justo antes
      await db.from("facturas").update({ estado: "rechazada", error: r.error, numero: null }).eq("id", id);
      return { error: `ARCA rechazó el comprobante: ${r.error}` };
    }
    return { error: "No pudimos conseguir un número libre en ARCA. Probá de nuevo." };
  } catch (e) {
    const motivo = e instanceof ErrorARCA ? e.message : "Algo falló al hablar con ARCA.";
    if (!(e instanceof ErrorARCA)) console.error("[arca] emitir", e);
    await db.from("facturas").update({ error: motivo }).eq("id", id);
    return { error: `${motivo} La factura quedó pendiente: tocá “Reintentar” para terminarla.` };
  }
}

// Qué decirle a la persona cuando la delegación no anda.
export function explicarDelegacion(error: string) {
  if (/relaciones|no autorizado|600|601|602/i.test(error))
    return "ARCA dice que tu CUIT todavía no delegó la facturación en VeciRed. Seguí los pasos de arriba (Administrador de Relaciones) y volvé a probar. Si recién lo hiciste, puede tardar unos minutos.";
  if (/punto de venta|PtoVta|11002/i.test(error)) return "Ese punto de venta no existe o no es de tipo “Web Services”. Crealo en ARCA (paso 2) y volvé a probar.";
  return error;
}
