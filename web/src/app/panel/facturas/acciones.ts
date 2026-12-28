"use server";

import { refresh } from "next/cache";
import { configARCA, ErrorARCA, ultimoComprobante, arcaListo } from "@/lib/arca/api";
import { emitirFactura, explicarDelegacion } from "@/lib/arca/facturar";
import { desglosar, esAlicuota, restar, sumar, type Alicuota, type Desglose, type Renglon } from "@/lib/arca/iva";
import { CONDICIONES_EMISOR, CONDICIONES_RECEPTOR, DOCS, esFactura, FACTURA_DE, FACTURAS, letraDe, letraPara, NOMBRE_TIPO, NOTA_DE, NOTAS_CREDITO, type CondicionEmisor, type CondicionReceptor, type Letra, type TipoDoc } from "@/lib/arca/tipos";
import { cuitValido, soloDigitos } from "@/lib/cuit";
import { totalReserva } from "@/lib/formato";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { quedanPorDevolver } from "@/lib/panel/devoluciones";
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
  const condicion: CondicionEmisor = t("condicion") in CONDICIONES_EMISOR ? (t("condicion") as CondicionEmisor) : "monotributo";
  const inscripto = condicion === "responsable_inscripto";
  const ivaDefecto = t("iva_defecto");
  const inicio = t("inicio_actividades");
  const iibb = t("ingresos_brutos");
  const campos: Record<string, string> = {};
  if (!cuitValido(cuit)) campos.cuit = "Revisá el CUIT: tiene que tener 11 números y el último tiene que coincidir (copialo de tu constancia de ARCA).";
  if (razon.length < 2) campos.razon_social = "Poné tu nombre o razón social, como figura en ARCA.";
  if (domicilio.length < 3) campos.domicilio = "Poné el domicilio fiscal o comercial.";
  if (!Number.isInteger(pv) || pv < 1 || pv > 99998) campos.punto_venta = "El punto de venta es un número, por ejemplo 2.";
  if (inicio && !/^\d{4}-\d{2}-\d{2}$/.test(inicio)) campos.inicio_actividades = "Fecha inválida.";
  // Las facturas A y B los tienen que llevar impresos.
  if (inscripto && !inicio) campos.inicio_actividades = "Poné cuándo empezaste la actividad: va impreso en las facturas A y B.";
  if (inscripto && !iibb) campos.ingresos_brutos = "Poné tu número de ingresos brutos (o “Exento”): va impreso en las facturas A y B.";
  if (Object.keys(campos).length) return { campos, error: "Revisá los datos marcados." };

  const { data: antes } = await db.from("arca_datos").select("cuit, punto_venta, probada_en, entorno, condicion").eq("comercio_id", a.comercio.id).maybeSingle();
  const igual = antes && (antes.condicion === "responsable_inscripto") === inscripto && antes.cuit === cuit && antes.punto_venta === pv && antes.entorno === configARCA()!.entorno;
  const { error } = await db.from("arca_datos").upsert({
    comercio_id: a.comercio.id,
    cuit,
    razon_social: razon.slice(0, 120),
    domicilio: domicilio.slice(0, 160),
    condicion,
    ...(inscripto && esAlicuota(ivaDefecto) ? { iva_defecto: ivaDefecto } : {}),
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
  const { data: datos } = await db.from("arca_datos").select("cuit, punto_venta, condicion").eq("comercio_id", a.comercio.id).maybeSingle();
  if (!datos) return { error: "Primero cargá tus datos fiscales." };
  try {
    const tipo = FACTURA_DE[letraPara(datos.condicion, "consumidorFinal")];
    const ultimo = await ultimoComprobante(datos.cuit, datos.punto_venta, tipo);
    await db.from("arca_datos").update({ probada_en: new Date().toISOString(), entorno: configARCA()!.entorno }).eq("comercio_id", a.comercio.id);
    refresh();
    return { ok: ultimo ? `Ya podés facturar (la última ${NOMBRE_TIPO[tipo]} de ese punto de venta es la N.º ${ultimo}).` : `Ya podés facturar: la próxima será tu primera ${NOMBRE_TIPO[tipo]} de ese punto de venta.` };
  } catch (e) {
    await db.from("arca_datos").update({ probada_en: null }).eq("comercio_id", a.comercio.id);
    refresh();
    return { error: e instanceof ErrorARCA ? explicarDelegacion(e.message) : "Algo falló al hablar con ARCA. Probá de nuevo." };
  }
}

// ---------------------------------------------------------------------
// Facturar una venta o unas reservas retiradas
// ---------------------------------------------------------------------
export type Receptor = { doc: TipoDoc; numero: string; condicion: CondicionReceptor; nombre: string; domicilio?: string };

function validarReceptor(r: Receptor, total: number, emisor: { cuit: string; condicion: CondicionEmisor }) {
  const doc = DOCS[r.doc] ? r.doc : "sinIdentificar";
  const cond = CONDICIONES_RECEPTOR[r.condicion] ? r.condicion : "consumidorFinal";
  const nro = soloDigitos(r.numero ?? "");
  const nombre = (r.nombre ?? "").trim().slice(0, 120) || null;
  const domicilio = (r.domicilio ?? "").trim().slice(0, 160) || null;
  const letra = letraPara(emisor.condicion, cond);
  const condicion: number = CONDICIONES_RECEPTOR[cond].id;
  if (doc === "sinIdentificar") {
    if (cond !== "consumidorFinal") return { error: "Para facturarle a un responsable inscripto, monotributista o exento hace falta su CUIT." };
    // RG 5700: a consumidor final desde $10.000.000 hay que identificarlo.
    if (total >= 10_000_000) return { error: "Desde $10.000.000 hay que poner el DNI o CUIT del cliente." };
    return { docTipo: DOCS.sinIdentificar as number, docNro: "0", condicion, nombre, domicilio, letra };
  }
  if (doc === "dni" && !/^\d{7,8}$/.test(nro)) return { error: "El DNI tiene que tener 7 u 8 números." };
  if ((doc === "cuit" || doc === "cuil") && !cuitValido(nro)) return { error: "Revisá el CUIT o CUIL del cliente." };
  if (doc !== "cuit" && cond !== "consumidorFinal") return { error: "Para esa condición frente al IVA hace falta el CUIT del cliente." };
  if (nro === emisor.cuit) return { error: "Ese CUIT es el tuyo: poné el del cliente." };
  if (letra === "A" && !nombre) return { error: "La Factura A tiene que llevar el nombre o la razón social del cliente." };
  if (letra === "A" && (domicilio?.length ?? 0) < 3) return { error: "La Factura A tiene que llevar el domicilio del cliente." };
  return { docTipo: DOCS[doc] as number, docNro: nro, condicion, nombre, domicilio, letra };
}

async function listoParaFacturar(comercioId: number) {
  const conf = configARCA();
  const db = supabaseAdmin();
  if (!conf || !db) return { error: NO_HABILITADA } as const;
  const { data: datos } = await db.from("arca_datos").select("cuit, punto_venta, probada_en, entorno, condicion, iva_defecto").eq("comercio_id", comercioId).maybeSingle();
  if (!datos) return { error: "Primero cargá tus datos fiscales en “Facturas de ARCA”." } as const;
  if (!datos.probada_en || datos.entorno !== conf.entorno) return { error: "Todavía no se probó la conexión con ARCA. Entrá a “Facturas de ARCA” y tocá “Probar conexión”." } as const;
  return { db, conf, datos } as const;
}
type Listo = Extract<Awaited<ReturnType<typeof listoParaFacturar>>, { db: unknown }>;

// Qué IVA lleva cada producto: el suyo o, si no tiene, el del comercio.
async function ivaDeProductos({ db, datos }: Listo, comercioId: number, ids: (number | null)[]) {
  const defecto: Alicuota = esAlicuota(datos.iva_defecto) ? datos.iva_defecto : "21";
  const buscar = [...new Set(ids.filter((x): x is number => x != null))];
  const { data, error } = buscar.length && datos.condicion === "responsable_inscripto" ? await db.from("productos").select("id, iva").eq("comercio_id", comercioId).in("id", buscar) : { data: [], error: null };
  if (error) throw new Error(`[arca] IVA de los productos: ${error.message}`);
  const propios = new Map((data ?? []).map((p) => [p.id, p.iva]));
  return (id: number | null): Alicuota => {
    const x = id == null ? null : propios.get(id);
    return esAlicuota(x) ? x : defecto;
  };
}

// El IVA discriminado, como se guarda: solo en A y B.
function conIVA(letra: Letra, alicuotas: Desglose[]) {
  if (letra === "C") return {};
  const { neto, iva, exento } = sumar(alicuotas);
  return { neto, iva, exento, alicuotas };
}

// Prepara la factura y pide el CAE. "previa" busca la que ya haya de lo mismo.
async function facturar(l: Listo, comercioId: number, autorId: string, de: { venta_id: number } | { reservas: number[] }, renglones: Renglon[], total: number, receptor: Receptor) {
  const { db, conf, datos } = l;
  const rec = validarReceptor(receptor, total, datos);
  if ("error" in rec) return { error: rec.error };
  const previa = async () => {
    const q = db.from("facturas").select("id").eq("comercio_id", comercioId).in("tipo", FACTURAS).neq("estado", "rechazada");
    const { data } = await ("venta_id" in de ? q.eq("venta_id", de.venta_id) : q.overlaps("reservas", de.reservas)).limit(1).maybeSingle();
    return data?.id;
  };
  let id = await previa();
  if (!id) {
    const { data: nueva } = await db
      .from("facturas")
      .insert({
        comercio_id: comercioId,
        ...de,
        tipo: FACTURA_DE[rec.letra],
        punto_venta: datos.punto_venta,
        fecha: new Date().toISOString().slice(0, 10),
        total,
        doc_tipo: rec.docTipo,
        doc_nro: rec.docNro,
        condicion_receptor: rec.condicion,
        receptor_nombre: rec.nombre,
        receptor_domicilio: rec.domicilio,
        cuit_emisor: datos.cuit,
        condicion_emisor: datos.condicion,
        renglones,
        ...conIVA(rec.letra, desglosar(renglones, total)),
        entorno: conf.entorno,
        autor_id: autorId,
      })
      .select("id")
      .single();
    id = nueva?.id ?? (await previa()); // si no entró, otra persona la hizo recién
    if (!id) return { error: "No pudimos preparar la factura. Probá de nuevo." };
  }
  const r = await emitirFactura(id);
  refresh();
  return "error" in r ? { id, error: r.error } : { id };
}

const redondear = (n: number) => Math.round(n * 100) / 100;

export async function facturarVenta(ventaId: number, receptor: Receptor): Promise<{ id?: number; error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const l = await listoParaFacturar(a.comercio.id);
  if ("error" in l) return { error: l.error };
  const { data: v } = await l.db
    .from("ventas")
    .select("id, comercio_id, total, anulada_en, venta_items(id, producto_id, nombre, cantidad, unidad, precio_unitario), devoluciones(total, devolucion_items(venta_item_id, cantidad))")
    .eq("id", ventaId)
    .maybeSingle();
  if (!v || v.comercio_id !== a.comercio.id) return { error: "No encontramos esa venta." };
  if (v.anulada_en) return { error: "La venta está anulada: no se puede facturar." };
  const items = [...(v.venta_items ?? [])].sort((x, y) => x.id - y.id);
  const quedan = quedanPorDevolver(items, (v.devoluciones ?? []).flatMap((d) => d.devolucion_items ?? []));
  const ivaDe = await ivaDeProductos(l, a.comercio.id, items.map((i) => i.producto_id));
  const renglones: Renglon[] = items
    .map((i) => ({ i, cantidad: quedan.get(i.id) ?? 0 }))
    .filter((x) => x.cantidad > 0)
    .map(({ i, cantidad }) => ({ item: i.id, nombre: i.nombre, cantidad, unidad: i.unidad, precio: Number(i.precio_unitario), importe: redondear(Number(i.precio_unitario) * cantidad), iva: ivaDe(i.producto_id) }));
  const total = redondear(Number(v.total) - (v.devoluciones ?? []).reduce((t, d) => t + Number(d.total), 0));
  if (total <= 0 || !renglones.some((x) => x.importe > 0)) return { error: "No queda nada para facturar en esta venta." };
  return facturar(l, a.comercio.id, a.usuario.id, { venta_id: ventaId }, renglones, total, receptor);
}

// Las reservas ya retiradas (una, o todas las de un mismo pedido).
export async function facturarReservas(reservas: number[], receptor: Receptor): Promise<{ id?: number; error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const ids = [...new Set((Array.isArray(reservas) ? reservas : []).filter((n) => Number.isInteger(n) && n > 0))].slice(0, 100);
  if (!ids.length) return { error: "No encontramos esas reservas." };
  const l = await listoParaFacturar(a.comercio.id);
  if ("error" in l) return { error: l.error };
  const { data: rs } = await l.db.from("reservas").select("id, estado, producto_id, producto_nombre, cantidad, precio_unitario, descuento, pedido, comprador_id").eq("comercio_id", a.comercio.id).in("id", ids).order("id");
  if (!rs || rs.length !== ids.length) return { error: "No encontramos esas reservas." };
  if (rs.some((r) => r.estado !== "retirada")) return { error: "Solo se facturan las reservas que el cliente ya retiró." };
  if (rs.length > 1 && (rs[0].pedido == null || rs.some((r) => r.pedido !== rs[0].pedido || r.comprador_id !== rs[0].comprador_id))) return { error: "Esas reservas no son del mismo pedido." };
  if (rs.some((r) => totalReserva(r) == null)) return { error: "Esta reserva no tiene precio: no se puede facturar desde acá." };
  const ivaDe = await ivaDeProductos(l, a.comercio.id, rs.map((r) => r.producto_id));
  const renglones: Renglon[] = rs.map((r) => {
    const importe = redondear(totalReserva(r)!);
    return { item: r.id, nombre: r.producto_nombre, cantidad: r.cantidad, unidad: "unidad", precio: redondear(importe / r.cantidad), importe, iva: ivaDe(r.producto_id) };
  });
  const total = redondear(renglones.reduce((t, x) => t + x.importe, 0));
  if (total <= 0) return { error: "No hay nada para facturar en esta reserva." };
  return facturar(l, a.comercio.id, a.usuario.id, { reservas: ids }, renglones, total, receptor);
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
// Nota de crédito: por una devolución o por todo lo que queda de la factura.
// Lleva siempre la misma letra que la factura.
// ---------------------------------------------------------------------
export async function notaDeCredito(facturaId: number, devolucionId: number | null): Promise<{ id?: number; error?: string }> {
  const a = await conPermiso("vender");
  if (!a) return { error: "No tenés permiso para facturar en este comercio." };
  const l = await listoParaFacturar(a.comercio.id);
  if ("error" in l) return { error: l.error };
  const { db, conf } = l;
  const { data: f } = await db.from("facturas").select("*").eq("id", facturaId).maybeSingle();
  if (!f || f.comercio_id !== a.comercio.id || !esFactura(f.tipo)) return { error: "No encontramos esa factura." };
  if (f.estado !== "emitida") return { error: "La factura todavía no está emitida." };
  if (f.entorno !== conf.entorno) return { error: "Esa factura es de prueba." };
  const letra = letraDe(f.tipo);

  const { data: notas, error: errorNotas } = await db.from("facturas").select("id, total, devolucion_id, estado, alicuotas").eq("asociada_id", facturaId).in("tipo", NOTAS_CREDITO).neq("estado", "rechazada");
  if (errorNotas || !notas) return { error: "No pudimos leer las notas de crédito de esta factura. Probá de nuevo." };
  const previa = notas.find((n) => n.devolucion_id === devolucionId);
  if (previa) {
    const r = previa.estado === "emitida" ? ({ ok: true } as const) : await emitirFactura(previa.id);
    refresh();
    return "error" in r ? { id: previa.id, error: r.error } : { id: previa.id };
  }
  const queda = redondear(Number(f.total) - notas.reduce((t, n) => t + Number(n.total), 0));
  let total = queda;
  let renglones: Renglon[] | null = null;
  // Anular: el IVA que queda de cada alícuota, para que la factura dé justo cero.
  let alicuotas = letra === "C" ? [] : restar((f.alicuotas ?? []) as Desglose[], notas.map((n) => (n.alicuotas ?? []) as Desglose[]));
  if (devolucionId) {
    const { data: d } = await db.from("devoluciones").select("total, venta_id, creada_en, devolucion_items(venta_item_id, producto_id, nombre, cantidad, unidad, precio_unitario)").eq("id", devolucionId).maybeSingle();
    if (!d || d.venta_id !== f.venta_id) return { error: "No encontramos esa devolución." };
    if (new Date(d.creada_en) < new Date(f.creada_en)) return { error: "Esa devolución es de antes de la factura: ya no está incluida en ella." };
    total = Math.min(redondear(Number(d.total)), queda);
    // Con el mismo IVA con que se facturó, aunque el del producto haya cambiado.
    const facturado = new Map(((f.renglones ?? []) as Renglon[]).map((x) => [x.item, x.iva]));
    const ivaDe = await ivaDeProductos(l, a.comercio.id, d.devolucion_items.map((x) => x.producto_id));
    renglones = d.devolucion_items.map((x) => ({ item: x.venta_item_id, nombre: x.nombre, cantidad: x.cantidad, unidad: x.unidad, precio: Number(x.precio_unitario), importe: redondear(Number(x.precio_unitario) * x.cantidad), iva: facturado.get(x.venta_item_id) ?? ivaDe(x.producto_id) }));
    if (total < queda) alicuotas = desglosar(renglones, total);
  }
  if (total <= 0) return { error: "Esa factura ya está anulada por completo con notas de crédito." };
  // Por los redondeos, lo que queda puede diferir en un centavo del total: se ajusta.
  if (letra !== "C" && sumar(alicuotas).total !== total) {
    const base = alicuotas.length ? alicuotas : ((f.alicuotas ?? []) as Desglose[]);
    alicuotas = desglosar(base.map((x) => ({ importe: x.base + x.iva, iva: x.alicuota })), total);
  }

  const { data: nueva, error } = await db
    .from("facturas")
    .insert({
      comercio_id: a.comercio.id,
      venta_id: f.venta_id,
      reservas: f.reservas,
      devolucion_id: devolucionId,
      asociada_id: f.id,
      tipo: NOTA_DE[letra],
      punto_venta: f.punto_venta,
      fecha: new Date().toISOString().slice(0, 10),
      total,
      doc_tipo: f.doc_tipo,
      doc_nro: f.doc_nro,
      condicion_receptor: f.condicion_receptor,
      receptor_nombre: f.receptor_nombre,
      receptor_domicilio: f.receptor_domicilio,
      cuit_emisor: f.cuit_emisor,
      condicion_emisor: f.condicion_emisor,
      renglones,
      ...conIVA(letra, alicuotas),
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
