// Piezas de la conexión con Mercado Pago que no hablan con nadie: cifrar las
// claves de cada comercio, verificar la firma de los avisos, armar la
// dirección de la sucursal y traducir el estado de una orden. Están aparte
// para poder probarlas (piezas.test.ts).

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// ---------------------------------------------------------------------
// Cifrado de las claves (AES-256-GCM). La llave sale de MP_CLAVE_TOKENS.
// ---------------------------------------------------------------------
const llave = (secreto: string) => createHash("sha256").update(secreto).digest();

export function cifrar(texto: string, secreto: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", llave(secreto), iv);
  const datos = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), datos.toString("base64url")].join(".");
}

export function descifrar(guardado: string, secreto: string) {
  const [v, iv, etiqueta, datos] = guardado.split(".");
  if (v !== "v1" || !iv || !etiqueta || !datos) throw new Error("Clave guardada con un formato desconocido");
  const d = createDecipheriv("aes-256-gcm", llave(secreto), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(etiqueta, "base64url"));
  return Buffer.concat([d.update(Buffer.from(datos, "base64url")), d.final()]).toString("utf8");
}

// ---------------------------------------------------------------------
// PKCE (para conectar la cuenta sin exponer el secreto)
// ---------------------------------------------------------------------
export function parPKCE() {
  const verificador = randomBytes(48).toString("base64url"); // 64 caracteres
  const desafio = createHash("sha256").update(verificador).digest("base64url");
  return { verificador, desafio };
}

// ---------------------------------------------------------------------
// Firma de los avisos (webhooks): x-signature = "ts=…,v1=…", y v1 es el
// HMAC-SHA256 con la clave secreta de "id:<data.id>;request-id:<x-request-id>;ts:<ts>;".
// ---------------------------------------------------------------------
export function firmaValida({ firma, pedido, dataId, secreto }: { firma: string | null; pedido: string | null; dataId: string | null; secreto: string }) {
  if (!firma) return false;
  const partes = Object.fromEntries(
    firma.split(",").map((p) => {
      const [k, ...v] = p.trim().split("=");
      return [k, v.join("=")];
    }),
  );
  const ts = partes.ts;
  const v1 = partes.v1;
  if (!ts || !v1) return false;
  // Mercado Pago pide el id en minúsculas si es alfanumérico.
  const id = dataId ? (/^[a-z0-9]+$/i.test(dataId) ? dataId.toLowerCase() : dataId) : null;
  const plantilla = `${id ? `id:${id};` : ""}${pedido ? `request-id:${pedido};` : ""}ts:${ts};`;
  const esperado = createHmac("sha256", secreto).update(plantilla).digest("hex");
  const a = Buffer.from(esperado);
  const b = Buffer.from(v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------
// Dirección de la sucursal ("Av. Independencia 1250" → calle y número)
// ---------------------------------------------------------------------
export function separarDireccion(direccion: string) {
  const limpia = direccion.split(",")[0].trim().replace(/\s+/g, " ");
  const m = limpia.match(/^(.*?)\s+(\d+)\s*(.*)$/);
  if (!m) return { calle: limpia || "Sin calle", numero: "0", referencia: "" };
  return { calle: m[1], numero: m[2], referencia: m[3] };
}

// ---------------------------------------------------------------------
// Localidad de la sucursal: Mercado Pago solo acepta las de su propia lista,
// que tiene más partidos que localidades (Maschwitz va como Escobar).
// ---------------------------------------------------------------------
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const LOCALIDADES: Record<string, string> = {
  "ingeniero maschwitz": "Escobar",
  "belen de escobar": "Escobar",
  garin: "Escobar",
  matheu: "Escobar",
  "maquinista savio": "Escobar",
  "loma verde": "Escobar",
  pacheco: "Tigre",
  "general pacheco": "Tigre",
  benavidez: "Tigre",
  nordelta: "Tigre",
  olivos: "Vicente López",
};
export function localidadMP(zona: string): { ciudad: string; provincia: string } {
  const z = sinAcentos(zona);
  if (z === "villa urquiza") return { ciudad: "Villa Urquiza", provincia: "Capital Federal" };
  return { ciudad: LOCALIDADES[z] ?? zona.trim(), provincia: "Buenos Aires" };
}

// Si no aceptó la localidad, el error trae la lista completa: se busca la que
// es igual sin mirar acentos o la más larga que esté dentro del nombre.
export function localidadDeError(zona: string, datos: unknown): string | null {
  const causas = (datos as { causes?: { description?: string }[] } | null)?.causes ?? [];
  const lista = causas.map((c) => c.description?.match(/city_name was invalid\. Valid values are:([\s\S]*)/)?.[1]).find(Boolean);
  if (!lista) return null;
  const validas = lista.split(",").map((v) => v.trim()).filter(Boolean);
  const z = sinAcentos(zona);
  return (
    validas.find((v) => sinAcentos(v) === z) ??
    validas.filter((v) => ` ${z} `.includes(` ${sinAcentos(v)} `)).sort((a, b) => b.length - a.length)[0] ??
    null
  );
}

// ---------------------------------------------------------------------
// Estado de una orden de Mercado Pago → estado del cobro en VeciRed
// ---------------------------------------------------------------------
export type EstadoCobro = "creado" | "pagado" | "cancelado" | "vencido" | "rechazado" | "devuelto";

export function estadoDeOrden(status: string | undefined | null): EstadoCobro {
  switch (status) {
    case "processed":
    case "approved":
      return "pagado";
    case "canceled":
    case "cancelled":
      return "cancelado";
    case "expired":
      return "vencido";
    case "refunded":
      return "devuelto";
    case "failed":
    case "rejected":
      return "rechazado";
    default:
      return "creado"; // created, action_required, at_terminal…: todavía esperando
  }
}

// Con qué medio queda la venta según cómo pagó en Mercado Pago.
export function medioDeVenta(tipo: string | null | undefined): "debito" | "credito" | "qr" {
  if (tipo === "credit_card") return "credito";
  if (tipo === "debit_card" || tipo === "prepaid_card") return "debito";
  return "qr"; // dinero en cuenta, billeteras y apps de bancos
}

// La venta se anuló y el comercio le dio la plata al cliente por otro lado.
export const devueltaAparte = (detalle: unknown) => (detalle as { devuelta_aparte?: boolean } | null)?.devuelta_aparte === true;

// Una referencia única y válida para Mercado Pago (letras, números, - y _; hasta 64).
export const nuevaReferencia = (comercioId: number) => `vr-${comercioId}-${Date.now().toString(36)}-${randomBytes(4).toString("hex")}`;

// ---------------------------------------------------------------------
// Orden con la plata retenida → en qué está
// ---------------------------------------------------------------------
export type EstadoRetenida = "retenida" | "cobrada" | "suelta" | "devuelta" | "en_proceso";

export function estadoRetenida(o: { status?: string; status_detail?: string }): EstadoRetenida {
  if (o.status_detail === "waiting_capture") return "retenida";
  switch (o.status) {
    case "processed":
      return /refunded/.test(o.status_detail ?? "") && o.status_detail !== "partially_refunded" ? "devuelta" : "cobrada";
    case "refunded":
      return "devuelta";
    case "canceled":
    case "cancelled":
    case "expired":
    case "failed":
      return "suelta";
    default:
      return "en_proceso";
  }
}
