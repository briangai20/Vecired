import "server-only";
import { supabaseAdmin } from "@/lib/supabase/admin";
import {
  accionWSFE,
  erroresWSFE,
  explicarErrores,
  leerConsulta,
  leerLogin,
  leerSolicitud,
  leerUltimo,
  firmar,
  pedidoAcceso,
  sobreConsultar,
  sobreLogin,
  sobreSolicitar,
  sobreUltimo,
  URLS,
  type Acceso,
  type Comprobante,
  type Entorno,
} from "./piezas";

// Lo que habla con ARCA. VeciRed tiene UN certificado (a nombre de su CUIT) y
// cada comercio, desde la página de ARCA, delega en VeciRed su facturación
// electrónica: así factura a nombre del comercio sin manejar sus claves.
//
// Variables (secretas, solo del servidor; en Vercel y en .env.local):
//   ARCA_CERTIFICADO: el certificado que dio ARCA (texto PEM, "-----BEGIN CERTIFICATE-----…").
//   ARCA_CLAVE_PRIVADA: la clave privada con que se pidió (texto PEM).
//   ARCA_CUIT: el CUIT de VeciRed (al que delegan los comercios).
//   ARCA_ENTORNO: "produccion" para facturas reales; si no, "homologacion" (pruebas).

const pem = (v: string | undefined) => v?.replace(/\\n/g, "\n").trim() ?? "";

export function configARCA() {
  const certificado = pem(process.env.ARCA_CERTIFICADO);
  const clave = pem(process.env.ARCA_CLAVE_PRIVADA);
  const cuit = (process.env.ARCA_CUIT ?? "").replace(/\D/g, "");
  const entorno: Entorno = process.env.ARCA_ENTORNO?.trim() === "produccion" ? "produccion" : "homologacion";
  if (!certificado.includes("BEGIN CERTIFICATE") || !clave.includes("PRIVATE KEY") || cuit.length !== 11) return null;
  return { certificado, clave, cuit, entorno };
}
export const arcaListo = () => !!configARCA() && !!supabaseAdmin();

export class ErrorARCA extends Error {}

async function enviar(url: string, cuerpo: string, accion: string) {
  let r: Response;
  try {
    r = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: `"${accion}"` },
      body: cuerpo,
      signal: AbortSignal.timeout(25_000),
      cache: "no-store",
    });
  } catch {
    throw new ErrorARCA("ARCA no responde. Puede estar caída: probá de nuevo en unos minutos.");
  }
  const texto = await r.text();
  if (!r.ok && !texto.includes("Envelope")) {
    console.error(`[arca] ${accion} → ${r.status}`, texto.slice(0, 400));
    throw new ErrorARCA(`ARCA respondió con un error (${r.status}). Probá de nuevo en unos minutos.`);
  }
  return texto;
}

// Permiso de acceso al servicio de facturas. Dura 12 horas y ARCA no da otro
// mientras está vigente: se guarda en la base y lo comparten todos los pedidos.
async function acceso(): Promise<Acceso> {
  const c = configARCA();
  const db = supabaseAdmin();
  if (!c || !db) throw new ErrorARCA("La factura electrónica todavía no está habilitada en VeciRed.");
  const leer = async () => {
    const { data } = await db.from("arca_accesos").select("token, sign, vence").eq("entorno", c.entorno).maybeSingle();
    return data && new Date(data.vence).getTime() - Date.now() > 5 * 60_000 ? data : null;
  };
  const guardado = await leer();
  if (guardado) return guardado;
  let cms: string;
  try {
    cms = firmar(pedidoAcceso("wsfe"), c.certificado, c.clave);
  } catch (e) {
    console.error("[arca] no se pudo firmar", e);
    throw new ErrorARCA("El certificado o la clave de VeciRed para ARCA no son válidos.");
  }
  const r = leerLogin(await enviar(URLS[c.entorno].wsaa, sobreLogin(cms), ""));
  if ("error" in r) {
    // Otro pedido lo acaba de sacar: se usa ese.
    if (/TA valido/i.test(r.error)) {
      await new Promise((ok) => setTimeout(ok, 1500));
      const otro = await leer();
      if (otro) return otro;
    }
    console.error("[arca] login", r.error);
    throw new ErrorARCA(`ARCA no dio acceso: ${r.error}`);
  }
  await db.from("arca_accesos").upsert({ entorno: c.entorno, token: r.token, sign: r.sign, vence: r.vence });
  return r;
}

const wsfe = async (metodo: string, cuerpo: string) => enviar(URLS[configARCA()!.entorno].wsfe, cuerpo, accionWSFE(metodo));

// Último número autorizado (sirve también para probar que la delegación anda).
export async function ultimoComprobante(cuit: string, ptoVta: number, tipo: number) {
  const r = leerUltimo(await wsfe("FECompUltimoAutorizado", sobreUltimo(await acceso(), cuit, ptoVta, tipo)));
  if ("errores" in r) throw new ErrorARCA(explicarErrores(r.errores));
  return r.numero;
}

export async function consultarComprobante(cuit: string, ptoVta: number, tipo: number, numero: number) {
  return leerConsulta(await wsfe("FECompConsultar", sobreConsultar(await acceso(), cuit, ptoVta, tipo, numero)));
}

export async function pedirCAE(cuit: string, c: Comprobante) {
  const xml = await wsfe("FECAESolicitar", sobreSolicitar(await acceso(), cuit, c));
  const generales = erroresWSFE(xml);
  const r = leerSolicitud(xml);
  if (!r.aprobado) return { aprobado: false as const, error: explicarErrores([...generales, ...r.errores, ...r.observaciones]), codigos: [...generales, ...r.errores, ...r.observaciones].map((e) => e.codigo) };
  return r;
}
