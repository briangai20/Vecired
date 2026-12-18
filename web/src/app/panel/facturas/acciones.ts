"use server";

import { refresh } from "next/cache";
import { configARCA, ErrorARCA, ultimoComprobante, arcaListo } from "@/lib/arca/api";
import { emitirFactura, explicarDelegacion } from "@/lib/arca/facturar";
import { CONDICIONES_RECEPTOR, DOCS, TIPOS, type CondicionReceptor, type TipoDoc } from "@/lib/arca/piezas";
import { cuitValido, soloDigitos } from "@/lib/cuit";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import type { Permiso } from "@/lib/panel/secciones";
import { supabaseAdmin } from "@/lib/supabase/admin";

async function conPermiso(permiso: Permiso) {
  const r = await accesoPanel();
  if ("falta" in r || !puede(r.acceso, permiso)) return null;
  return r.acceso;
}

const NO_HABILITADA = "La factura electrónica todavía no está habilitada en VeciRed.";

// ---------------------------------------------------------------------
// Datos fiscales del comercio y prueba de la delegación
// ---------------------------------------------------------------------
export type EstadoDatos = { ok?: string; error?: string; campos?: Record<string, string> };

export async function guardarDatosARCA(_: EstadoDatos, d: FormData): Promise<EstadoDatos> {
  const a = await conPermiso("comercio");
  if (!a) return { error: "Solo quien maneja los datos del comercio puede cambiar esto." };
  const db = supabaseAdmin();
  if (!db || !configARCA()) return { error: NO_HABILITADA };
  const t = (k: string) => String(d.get(k) ?? "").trim();
  const cuit = soloDigitos(t("cuit"));
  const razon = t("razon_social");
  const domicilio = t("domicilio");
  const pv = Number(t("punto_venta"));
  const condicion = t("condicion") === "exento" ? "exento" : "monotributo";
  const inicio = t("inicio_actividades");
  const iibb = t("ingresos_brutos");
  const campos: Record<string, string> = {};
  if (!cuitValido(cuit)) campos.cuit = "Revisá el CUIT: tiene que tener 11 números y el último tiene que coincidir (copialo de tu constancia de ARCA).";
  if (razon.length < 2) campos.razon_social = "Poné tu nombre o razón social, como figura en ARCA.";
  if (domicilio.length < 3) campos.domicilio = "Poné el domicilio fiscal o comercial.";
  if (!Number.isInteger(pv) || pv < 1 || pv > 99998) campos.punto_venta = "El punto de venta es un número, por ejemplo 2.";
  if (inicio && !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) campos.inicio_actividades = "Fecha inválida.";
  if (Object.keys(campos).length) return { campos, error: "Revisá los datos marcados." };

  const { data: antes } = await db.from("arca_datos").select("cuit, punto_venta, probada_en, entorno").eq("comercio_id", a.comercio.id).maybeSingle();
  const igual = antes && antes.cuit === cuit && antes.punto_venta === pv && antes.entorno === configARCA()!.entorno;
  const { error } = await db.from("arca_datos").upsert({
    comercio_id: a.comercio.id,
    cuit,
    razon_social: razon.slice(0, 120),
    domicilio: domicilio.slice(0, 160),
    condicion,
    punto_venta: pv,
    inicio_actividades: inicio || null,
    ingresos_brutos: iibb.slice(0, 30) || null,
    probada_en: igual ? antes.probada_en : null,
    entorno: configARCA()!.entorno,
    actualizado_en: new Date().toISOString(),
    actualizado_por: a.usuario.id,
  });
  if (error) return { error: "No pudimos guardar los datos. Probá de nuevo." };
  refresh();
  if (igual && antes.probada_en) return { ok: "Datos guardados." };
  // Cambió el CUIT o el punto de venta: se prueba de nuevo que la delegación anda.
  const p = await probarARCA();
  return p.error ? { error: `Datos guardados, pero todavía no se puede facturar. ${p.error}` } : { ok: `Datos guardados y conexión con ARCA probada. ${p.ok}` };
}

export async function probarARCA(): Promise<{ ok?: string; error?: string }> {
  const a = await conPermiso("comercio");
  if (!a) return { error: "Solo quien maneja los datos del comercio puede probar la conexión." };
  if (!arcaListo()) return { error: NO_HABILITADA };
  const db = supabaseAdmin()!;
  const { data: datos } = await db.from("arca_datos").select("cuit, punto_venta").eq("comercio_id", a.comercio.id).maybeSingle();
  if (!datos) return { error: "Primero cargá tus datos fiscales." };
  try {
    const ultimo = await ultimoComprobante(datos.cuit, datos.punto_venta, TIPOS.facturaC);
    await db.from("arca_datos").update({ probada_en: new Date().toISOString(), entorno: configARCA()!.entorno }).eq("comercio_id", a.comercio.id);
    refresh();
    return { ok: ultimo ? `Ya podés facturar (la última Factura C de ese punto de venta es la N.º ${ultimo}).` : "Ya podés facturar: la próxima será tu primera Factura C de ese punto de venta." };
  } catch (e) {
    await db.from("arca_datos").update({ probada_en: null }).eq("comercio_id", a.comercio.id);
    refresh();
    return { error: e instanceof ErrorARCA ? explicarDelegacion(e.message) : "Algo falló al hablar con ARCA. Probá de nuevo." };
  }
}

// ---------------------------------------------------------------------
// Facturar una venta
// ---------------------------------------------------------------------
export type Receptor = { doc: TipoDoc; numero: string; condicion: CondicionReceptor; nombre: string };

function validarReceptor(r: Receptor, total: number): { docTipo: number; docNro: string; condicion: number; nombre: string | null } | { error: string } {
  const doc = DOCS[r.doc] ? r.doc : "sinIdentificar";
  const cond = CONDICIONES_RECEPTOR[r.condicion] ? r.condicion : "consumidorFinal";
  const nro = soloDigitos(r.numero ?? "");
  const nombre = (r.nombre ?? "").trim().slice(0, 120) || null;
  if (doc === "sinIdentificar") {
    if (cond !== "consumidorFinal") return { error: "Para facturarle a un responsable inscripto, monotributista o exento hace falta su CUIT." };
    // RG 5700: a consumidor final desde $10.000.000 hay que identificarlo.
    if (total >= 10_000_000) return { error: "Desde $10.000.000 hay que poner el DNI o CUIT del cliente." };
    return { docTipo: DOCS.sinIdentificar, docNro: "0", condicion: CONDICIONES_RECEPTOR.consumidorFinal.id, nombre };
  }
  if (doc === "dni" && !/^\d{7,8}$/.test(nro)) return { error: "El DNI tiene que tener 7 u 8 números." };
  if ((doc === "cuit" || doc === "cuil") && !cuitValido(nro)) return { error: "Revisá el CUIT o CUIL del cliente." };
  if (doc !== "cuit" && cond !== "consumidorFinal") return { error: "Para esa condición frente al IVA hace falta el CUIT del cliente." };
  return { docTipo: DOCS[doc], docNro: nro, condicion: CONDICIONES_RECEPTOR[cond].id, nombre };
}

async function listoParaFacturar(comercioId: number) {
  const conf = configARCA();
  const db = supabaseAdmin();
  if (!conf || !db) return { error: NO_HABILITADA } as const;
  const { data: datos } = await db.from("arca_datos").select("cuit, punto_venta, probada_en, entorno").eq("comercio_id", comercioId).maybeSingle();
  if (!datos) return { error: "Primero cargá tus datos fiscales en “Facturas de ARCA”." } as const;
  if (!datos.probada_en || datos.entorno !== conf.entorno) return { error: "Todavía no se probó la conexión con ARCA. Entrá a “Facturas de ARCA” y tocá “Probar conexión”." } as const;
  return { db, conf, datos } as const;
}

export async function facturarVenta(ventaId: number, receptor: Receptor): Promise<{ id?: number; error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const l = await listoParaFacturar(a.comercio.id);
  if ("error" in l) return { error: l.error };
  const { db, conf, datos } = l;
  const { data: v } = await db.from("ventas").select("id, comercio_id, total, anulada_en, creada_en, devoluciones(total)").eq("id", ventaId).maybeSingle();
  if (!v || v.comercio_id !== a.comercio.id) return { error: "No encontramos esa venta." };
  if (v.anulada_en) return { error: "La venta está anulada: no se puede facturar." };
  const total = Math.round((Number(v.total) - (v.devoluciones ?? []).reduce((t, d) => t + Number(d.total), 0)) * 100) / 100;
  if (total <= 0) return { error: "No queda nada para facturar en esta venta." };
  // ARCA acepta Factura C con fecha de hasta 5 días atrás; se emite con la de hoy.
  const rec = validarReceptor(receptor, total);
  if ("error" in rec) return { error: rec.error };

  // ¿Ya había una (pendiente o hecha)?
  const { data: previa } = await db.from("facturas").select("id, estado").eq("venta_id", ventaId).eq("tipo", TIPOS.facturaC).neq("estado", "rechazada").maybeSingle();
  let id = previa?.id;
  if (!id) {
    const { data: nueva, error } = await db
      .from("facturas")
      .insert({
        comercio_id: a.comercio.id,
        venta_id: ventaId,
        tipo: TIPOS.facturaC,
        punto_venta: datos.punto_venta,
        fecha: new Date().toISOString().slice(0, 10),
        total,
        doc_tipo: rec.docTipo,
        doc_nro: rec.docNro,
        condicion_receptor: rec.condicion,
        receptor_nombre: rec.nombre,
        cuit_emisor: datos.cuit,
        entorno: conf.entorno,
        autor_id: a.usuario.id,
      })
      .select("id")
      .single();
    if (error || !nueva) {
      const { data: otra } = await db.from("facturas").select("id").eq("venta_id", ventaId).eq("tipo", TIPOS.facturaC).neq("estado", "rechazada").maybeSingle();
      if (!otra) return { error: "No pudimos preparar la factura. Probá de nuevo." };
      id = otra.id;
    } else id = nueva.id;
  }
  const r = await emitirFactura(id);
  refresh();
  return "error" in r ? { id, error: r.error } : { id };
}

export async function reintentarFactura(id: number): Promise<{ error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const { data: f } = await supabaseAdmin()!.from("facturas").select("comercio_id").eq("id", id).maybeSingle();
  if (f?.comercio_id !== a.comercio.id) return { error: "No encontramos esa factura." };
  const r = await emitirFactura(id);
  refresh();
  return "error" in r ? { error: r.error } : {};
}

// ---------------------------------------------------------------------
// Nota de crédito: por una devolución o por el total (venta anulada)
// ---------------------------------------------------------------------
export async function notaDeCredito(facturaId: number, devolucionId: number | null): Promise<{ id?: number; error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const l = await listoParaFacturar(a.comercio.id);
  if ("error" in l) return { error: l.error };
  const { db, conf } = l;
  const { data: f } = await db.from("facturas").select("*").eq("id", facturaId).maybeSingle();
  if (!f || f.comercio_id !== a.comercio.id || f.tipo !== TIPOS.facturaC) return { error: "No encontramos esa factura." };
  if (f.estado !== "emitida") return { error: "La factura todavía no está emitida." };
  if (f.entorno !== conf.entorno) return { error: "Esa factura es de prueba." };

  const { data: notas } = await db.from("facturas").select("id, total, devolucion_id, estado").eq("asociada_id", facturaId).eq("tipo", TIPOS.notaCreditoC).neq("estado", "rechazada");
  const yaAcreditado = (notas ?? []).reduce((t, n) => t + Number(n.total), 0);
  let total: number;
  if (devolucionId) {
    const previa = notas?.find((n) => n.devolucion_id === devolucionId);
    if (previa) {
      const r = previa.estado === "emitida" ? ({ ok: true } as const) : await emitirFactura(previa.id);
      refresh();
      return "error" in r ? { id: previa.id, error: r.error } : { id: previa.id };
    }
    const { data: d } = await db.from("devoluciones").select("total, venta_id").eq("id", devolucionId).maybeSingle();
    if (!d || d.venta_id !== f.venta_id) return { error: "No encontramos esa devolución." };
    total = Number(d.total);
  } else {
    const previa = notas?.find((n) => n.devolucion_id === null);
    if (previa) {
      const r = previa.estado === "emitida" ? ({ ok: true } as const) : await emitirFactura(previa.id);
      refresh();
      return "error" in r ? { id: previa.id, error: r.error } : { id: previa.id };
    }
    total = Number(f.total) - yaAcreditado;
  }
  total = Math.min(Math.round(total * 100) / 100, Math.round((Number(f.total) - yaAcreditado) * 100) / 100);
  if (total <= 0) return { error: "Esa factura ya está anulada por completo con notas de crédito." };

  const { data: nueva, error } = await db
    .from("facturas")
    .insert({
      comercio_id: a.comercio.id,
      venta_id: f.venta_id,
      devolucion_id: devolucionId,
      asociada_id: f.id,
      tipo: TIPOS.notaCreditoC,
      punto_venta: f.punto_venta,
      fecha: new Date().toISOString().slice(0, 10),
      total,
      doc_tipo: f.doc_tipo,
      doc_nro: f.doc_nro,
      condicion_receptor: f.condicion_receptor,
      receptor_nombre: f.receptor_nombre,
      cuit_emisor: f.cuit_emisor,
      entorno: conf.entorno,
      autor_id: a.usuario.id,
    })
    .select("id")
    .single();
  if (error || !nueva) return { error: "No pudimos preparar la nota de crédito. Probá de nuevo." };
  const r = await emitirFactura(nueva.id);
  refresh();
  return "error" in r ? { id: nueva.id, error: r.error } : { id: nueva.id };
}
