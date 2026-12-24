import "server-only";
import { randomUUID } from "node:crypto";
import { SITIO } from "@/lib/sitio";
import { supabaseAdmin } from "@/lib/supabase/admin";
import type { Tabla } from "@/lib/supabase/tipos";
import { cifrar, descifrar, localidadDeError, localidadMP, separarDireccion } from "./piezas";

// Lo que habla con Mercado Pago. Cada comercio conecta su propia cuenta
// (OAuth): VeciRed guarda su clave cifrada y con ella crea los cobros en SU
// cuenta, así la plata le entra directo a él.
//
// Variables (secretas, solo del servidor; en Vercel y en .env.local):
//   MP_CLIENT_ID, MP_CLIENT_SECRET: los de la aplicación de VeciRed en Mercado Pago.
//   MP_CLAVE_TOKENS: una frase larga al azar para cifrar las claves de los comercios.
//   MP_SECRETO_AVISOS: la clave secreta de los avisos (webhooks) de la aplicación.
//   MP_VUELTA (opcional): la dirección de vuelta al conectar; si no, la de vecired.com.ar.

const API = "https://api.mercadopago.com";
const limpio = (v: string | undefined) => v?.replace(/\s/g, "") || "";

export function configMP() {
  const clientId = limpio(process.env.MP_CLIENT_ID);
  const secreto = limpio(process.env.MP_CLIENT_SECRET);
  const claveTokens = process.env.MP_CLAVE_TOKENS?.trim() ?? "";
  if (!clientId || !secreto || claveTokens.length < 24) return null;
  return { clientId, secreto, claveTokens, vuelta: limpio(process.env.MP_VUELTA) || `${SITIO}/panel/mercadopago/vuelta` };
}
export const mpListo = () => !!configMP() && !!supabaseAdmin();

export class ErrorMP extends Error {
  constructor(
    mensaje: string,
    public estado: number,
    public datos?: unknown,
  ) {
    super(mensaje);
  }
}

async function llamar<T>(metodo: "GET" | "POST" | "PUT" | "PATCH", ruta: string, token: string | null, cuerpo?: unknown, idempotencia?: string): Promise<T> {
  const r = await fetch(`${API}${ruta}`, {
    method: metodo,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(idempotencia ? { "X-Idempotency-Key": idempotencia } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const texto = await r.text();
  let datos: unknown = null;
  try {
    datos = texto ? JSON.parse(texto) : null;
  } catch {
    datos = texto;
  }
  if (!r.ok) {
    console.error(`[mercadopago] ${metodo} ${ruta} → ${r.status}`, texto.slice(0, 500));
    throw new ErrorMP(`Mercado Pago respondió ${r.status}`, r.status, datos);
  }
  return datos as T;
}

// Los datos del comercio que pide Mercado Pago para su sucursal.
export type ComercioMP = { id: number; nombre: string; direccion: string; lat: number | null; lng: number | null; zona: string | null };
export async function comercioParaMP(c: Tabla<"comercios">): Promise<ComercioMP> {
  const { data: z } = c.zona_id ? await supabaseAdmin()!.from("zonas").select("nombre").eq("id", c.zona_id).maybeSingle() : { data: null };
  return { id: c.id, nombre: c.nombre, direccion: c.direccion, lat: c.lat, lng: c.lng, zona: z?.nombre ?? null };
}

// ---------------------------------------------------------------------
// Conectar la cuenta (OAuth con PKCE)
// ---------------------------------------------------------------------
export function urlAutorizacion(estado: string, desafio: string) {
  const c = configMP();
  if (!c) throw new Error("Falta configurar Mercado Pago");
  const p = new URLSearchParams({ client_id: c.clientId, response_type: "code", platform_id: "mp", state: estado, redirect_uri: c.vuelta, code_challenge: desafio, code_challenge_method: "S256" });
  return `https://auth.mercadopago.com.ar/authorization?${p}`;
}

type RespuestaToken = { access_token: string; refresh_token?: string; expires_in: number; user_id: number; public_key?: string };

export async function canjearCodigo(codigo: string, verificador: string) {
  const c = configMP()!;
  return llamar<RespuestaToken>("POST", "/oauth/token", null, {
    client_id: c.clientId,
    client_secret: c.secreto,
    grant_type: "authorization_code",
    code: codigo,
    redirect_uri: c.vuelta,
    code_verifier: verificador,
  });
}

// Con claves de prueba (MP_PRUEBA=1) solo se conectan cuentas de prueba: que
// probando en la compu no se enganche una cuenta con plata de verdad.
export async function cuentaPermitida(token: string) {
  if (!enPrueba()) return true;
  const yo = await llamar<{ tags?: string[] }>("GET", "/users/me", token);
  return !!yo.tags?.includes("test_user");
}

// Guarda la conexión (cifrada) y prepara la sucursal y la caja donde se generan los QR.
export async function guardarConexion(comercio: ComercioMP, t: RespuestaToken, usuario: string) {
  const c = configMP()!;
  const db = supabaseAdmin()!;
  const { error } = await db.from("mp_cuentas").upsert({
    comercio_id: comercio.id,
    mp_usuario: t.user_id,
    token_cifrado: cifrar(t.access_token, c.claveTokens),
    refresco_cifrado: t.refresh_token ? cifrar(t.refresh_token, c.claveTokens) : null,
    vence_en: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    sucursal_id: null,
    caja_externa: null,
    conectada_en: new Date().toISOString(),
    conectada_por: usuario,
  });
  if (error) throw new Error(`No se pudo guardar la conexión: ${error.message}`);
  // Si falla, la conexión queda igual: se vuelve a intentar con el primer cobro.
  await prepararCaja(comercio).catch((e) => console.error("[mercadopago] no se pudo preparar la caja", comercio.id, e instanceof ErrorMP ? e.datos : e));
}

// La clave del comercio, renovada si vence en menos de 15 días.
async function cuentaDe(comercioId: number) {
  const c = configMP();
  const db = supabaseAdmin();
  if (!c || !db) return null;
  const { data: cu } = await db.from("mp_cuentas").select("*").eq("comercio_id", comercioId).maybeSingle();
  if (!cu) return null;
  let token = descifrar(cu.token_cifrado, c.claveTokens);
  if (new Date(cu.vence_en).getTime() - Date.now() < 15 * 86_400_000 && cu.refresco_cifrado) {
    try {
      const t = await llamar<RespuestaToken>("POST", "/oauth/token", null, {
        client_id: c.clientId,
        client_secret: c.secreto,
        grant_type: "refresh_token",
        refresh_token: descifrar(cu.refresco_cifrado, c.claveTokens),
      });
      token = t.access_token;
      await db
        .from("mp_cuentas")
        .update({
          token_cifrado: cifrar(t.access_token, c.claveTokens),
          refresco_cifrado: t.refresh_token ? cifrar(t.refresh_token, c.claveTokens) : cu.refresco_cifrado,
          vence_en: new Date(Date.now() + t.expires_in * 1000).toISOString(),
        })
        .eq("comercio_id", comercioId);
    } catch (e) {
      console.error("[mercadopago] no se pudo renovar la clave", comercioId, e);
    }
  }
  return { ...cu, token };
}

export async function desconectar(comercioId: number) {
  const db = supabaseAdmin();
  if (!db) return;
  await db.from("mp_cuentas").delete().eq("comercio_id", comercioId);
}

// ---------------------------------------------------------------------
// Sucursal y caja (store y POS): donde viven los QR del comercio
// ---------------------------------------------------------------------
async function prepararCaja(comercio: ComercioMP) {
  const cu = await cuentaDe(comercio.id);
  if (!cu || cu.caja_externa) return;
  const db = supabaseAdmin()!;
  const externa = `vr${comercio.id}`;
  let sucursal = cu.sucursal_id;
  if (!sucursal) {
    const d = separarDireccion(comercio.direccion);
    const zona = comercio.zona ?? comercio.direccion.split(",")[1]?.trim() ?? "";
    const lugar = localidadMP(zona);
    const rutaSucursales = `/users/${cu.mp_usuario}/stores`;
    const sucursalExterna = `vrsuc${comercio.id}`;
    const crear = (ciudad: string) =>
      llamar<{ id: number | string }>("POST", rutaSucursales, cu.token, {
        name: comercio.nombre.slice(0, 60),
        external_id: sucursalExterna,
        location: {
          street_number: d.numero,
          street_name: d.calle,
          city_name: ciudad,
          state_name: lugar.provincia,
          latitude: comercio.lat ?? -34.6037,
          longitude: comercio.lng ?? -58.3816,
          reference: [d.referencia, zona].filter(Boolean).join(", ").slice(0, 100) || comercio.direccion.slice(0, 100),
        },
      });
    // Si ya se había conectado antes con esta cuenta, la sucursal existe.
    const previa = await llamar<{ results?: { id: number | string; external_id?: string }[] }>("GET", `${rutaSucursales}/search?external_id=${sucursalExterna}`, cu.token).catch((e: ErrorMP) => {
      if (e.estado === 404) return { results: [] };
      throw e;
    });
    const s =
      previa.results?.find((r) => r.external_id === sucursalExterna) ??
      (await crear(lugar.ciudad).catch((e) => {
        const otra = e instanceof ErrorMP ? localidadDeError(zona, e.datos) : null;
        if (!otra) throw e;
        return crear(otra);
      }));
    sucursal = String(s.id);
    await db.from("mp_cuentas").update({ sucursal_id: sucursal }).eq("comercio_id", comercio.id);
  }
  // El nombre de la caja no admite acentos ni signos.
  await llamar("POST", "/v2/pos", cu.token, { name: `Mostrador ${comercio.id}`, store_id: String(sucursal), external_id: externa, config: { qr: { operating_mode: "pdv" } } }, randomUUID()).catch((e: ErrorMP) => {
    // Si ya existía (se conectó antes), sirve igual.
    if (e.estado !== 409) throw e;
  });
  await db.from("mp_cuentas").update({ caja_externa: externa }).eq("comercio_id", comercio.id);
}

// ---------------------------------------------------------------------
// Cobros con QR (API de Orders)
// ---------------------------------------------------------------------
type Orden = {
  id: string;
  status: string;
  status_detail?: string;
  type_response?: { qr_data?: string };
  qr_data?: string;
  transactions?: { payments?: { id: string; status?: string; payment_method?: { id?: string; type?: string } }[] };
};

export async function crearOrdenQR(comercio: ComercioMP, monto: number, referencia: string, descripcion: string) {
  let cu = await cuentaDe(comercio.id);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  if (!cu.caja_externa) {
    await prepararCaja(comercio);
    cu = (await cuentaDe(comercio.id))!;
  }
  const o = await llamar<Orden>(
    "POST",
    "/v1/orders",
    cu.token,
    {
      type: "qr",
      total_amount: monto.toFixed(2),
      description: descripcion.slice(0, 150),
      external_reference: referencia,
      expiration_time: "PT15M",
      config: { qr: { external_pos_id: cu.caja_externa, mode: "dynamic" } },
      transactions: { payments: [{ amount: monto.toFixed(2) }] },
    },
    referencia,
  );
  const qr = o.type_response?.qr_data ?? o.qr_data;
  if (!qr) throw new Error("Mercado Pago no devolvió el QR");
  return { orden: o.id, qr };
}

export async function leerOrden(comercioId: number, orden: string) {
  const cu = await cuentaDe(comercioId);
  if (!cu) return null;
  const o = await llamar<Orden>("GET", `/v1/orders/${encodeURIComponent(orden)}`, cu.token);
  const pago = o.transactions?.payments?.[0];
  return { status: o.status, pago: pago?.id ?? null, medio: pago?.payment_method?.type ?? pago?.payment_method?.id ?? null };
}

export async function cancelarOrden(comercioId: number, orden: string) {
  const cu = await cuentaDe(comercioId);
  if (!cu) return;
  await llamar("POST", `/v1/orders/${encodeURIComponent(orden)}/cancel`, cu.token, undefined, randomUUID());
}

// ---------------------------------------------------------------------
// Pago online de reservas: la plata queda retenida en la tarjeta (API de
// Orders con capture_mode "manual") y se cobra cuando el cliente retira.
// ---------------------------------------------------------------------
// La clave pública de VeciRed: con ella el formulario de tarjeta (que es de
// Mercado Pago) cifra los datos. MP_PUBLIC_KEY, y MP_PRUEBA=1 con claves de prueba.
export const clavePublicaMP = () => limpio(process.env.MP_PUBLIC_KEY);
export const pagoOnlineListo = () => mpListo() && !!clavePublicaMP();
const enPrueba = () => process.env.MP_PRUEBA?.trim() === "1";

export type OrdenRetenida = { id: string; status?: string; status_detail?: string };

export async function retenerTarjeta(comercioId: number, p: { referencia: string; monto: number; tarjeta: string; marca: string; mail: string }) {
  const cu = await cuentaDe(comercioId);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  const monto = p.monto.toFixed(2);
  return llamar<OrdenRetenida>(
    "POST",
    "/v1/orders",
    cu.token,
    {
      type: "online",
      processing_mode: "automatic",
      capture_mode: "manual",
      external_reference: p.referencia,
      total_amount: monto,
      // Con claves de prueba, Mercado Pago solo acepta mails de prueba.
      payer: { email: enPrueba() ? "test_vecired@testuser.com" : p.mail },
      transactions: { payments: [{ amount: monto, payment_method: { id: p.marca, type: "credit_card", token: p.tarjeta, installments: 1 } }] },
    },
    p.referencia,
  );
}

async function sobreOrden(comercioId: number, orden: string, accion: "capture" | "cancel" | "refund") {
  const cu = await cuentaDe(comercioId);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  // Repetirlo no lo hace dos veces: Mercado Pago lo rechaza según el estado de la orden.
  await llamar("POST", `/v1/orders/${encodeURIComponent(orden)}/${accion}`, cu.token, undefined, randomUUID());
}
export const cobrarRetenida = (comercio: number, orden: string) => sobreOrden(comercio, orden, "capture");
export const soltarRetenida = (comercio: number, orden: string) => sobreOrden(comercio, orden, "cancel");
export const devolverOrden = (comercio: number, orden: string) => sobreOrden(comercio, orden, "refund");

// Devuelve una parte de lo pagado. Con la misma clave, repetirlo no devuelve dos veces.
export type Reembolso = { id: string; amount?: string; status?: string };
type OrdenConReembolsos = { transactions?: { payments?: { id: string }[]; refunds?: Reembolso[] } };
const hechos = (o: OrdenConReembolsos) => (o.transactions?.refunds ?? []).filter((r) => r.status === "processed");
export async function reembolsosDe(comercioId: number, orden: string) {
  const cu = await cuentaDe(comercioId);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  const o = await llamar<OrdenConReembolsos>("GET", `/v1/orders/${encodeURIComponent(orden)}`, cu.token);
  return { pago: o.transactions?.payments?.[0]?.id ?? null, reembolsos: hechos(o) };
}
export async function devolverParteOrden(comercioId: number, orden: string, pago: string, monto: number, clave: string) {
  const cu = await cuentaDe(comercioId);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  return hechos(await llamar<OrdenConReembolsos>("POST", `/v1/orders/${encodeURIComponent(orden)}/refund`, cu.token, { transactions: [{ id: pago, amount: monto.toFixed(2) }] }, clave));
}

export async function leerRetenida(comercioId: number, orden: string) {
  const cu = await cuentaDe(comercioId);
  if (!cu) throw new Error("El comercio no tiene Mercado Pago conectado");
  return llamar<OrdenRetenida>("GET", `/v1/orders/${encodeURIComponent(orden)}`, cu.token);
}
