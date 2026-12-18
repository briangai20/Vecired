// Factura electrónica de ARCA (ex AFIP): las piezas que no hablan con nadie.
// Armar los pedidos (XML/SOAP), leer las respuestas, la fecha, el importe y
// el QR que va impreso en la factura. Probadas en piezas.test.ts.
//
// Servicios: WSAA (pide el permiso, "ticket de acceso", con el certificado de
// VeciRed) y WSFEv1 (autoriza cada factura y devuelve el CAE). Cada comercio
// delega en VeciRed su facturación desde la página de ARCA.

import forge from "node-forge";

export type Entorno = "homologacion" | "produccion";
export const URLS: Record<Entorno, { wsaa: string; wsfe: string }> = {
  homologacion: { wsaa: "https://wsaahomo.afip.gov.ar/ws/services/LoginCms", wsfe: "https://wswhomo.afip.gov.ar/wsfev1/service.asmx" },
  produccion: { wsaa: "https://wsaa.afip.gov.ar/ws/services/LoginCms", wsfe: "https://servicios1.afip.gov.ar/wsfev1/service.asmx" },
};

// Tipos de comprobante (por ahora, los de monotributistas y exentos).
export const TIPOS = { facturaC: 11, notaDebitoC: 12, notaCreditoC: 13 } as const;
export const NOMBRE_TIPO: Record<number, string> = { 11: "Factura C", 12: "Nota de débito C", 13: "Nota de crédito C" };

// Documento del cliente.
export const DOCS = { cuit: 80, cuil: 86, dni: 96, sinIdentificar: 99 } as const;
export type TipoDoc = keyof typeof DOCS;

// Condición frente al IVA de quien recibe la factura (obligatoria desde 2025).
export const CONDICIONES_RECEPTOR = {
  consumidorFinal: { id: 5, t: "Consumidor final" },
  responsableInscripto: { id: 1, t: "Responsable inscripto" },
  monotributo: { id: 6, t: "Monotributista" },
  exento: { id: 4, t: "Exento" },
} as const;
export type CondicionReceptor = keyof typeof CONDICIONES_RECEPTOR;

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const escapar = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const desescapar = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Primer <etiqueta> (con o sin prefijo de espacio de nombres) y su contenido.
export function etiqueta(xml: string, nombre: string): string | null {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${nombre}>`));
  return m ? m[1] : null;
}
export function todas(xml: string, nombre: string): string[] {
  return [...xml.matchAll(new RegExp(`<(?:[\\w-]+:)?${nombre}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${nombre}>`, "g"))].map((m) => m[1]);
}

// Fecha en Argentina como AAAAMMDD (la que pide ARCA).
export function fechaARCA(d: Date) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p.replace(/-/g, "");
}
export const fechaDeARCA = (f: string) => (/^\d{8}$/.test(f) ? `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}` : null);

// Importe con 2 decimales y punto.
export const importe = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

// ---------------------------------------------------------------------
// WSAA: pedido de acceso (TRA) y su respuesta
// ---------------------------------------------------------------------
export function pedidoAcceso(servicio: string, ahora = new Date()) {
  const desde = new Date(ahora.getTime() - 10 * 60_000).toISOString();
  const hasta = new Date(ahora.getTime() + 10 * 60_000).toISOString();
  return `<?xml version="1.0" encoding="UTF-8"?><loginTicketRequest version="1.0"><header><uniqueId>${Math.floor(ahora.getTime() / 1000)}</uniqueId><generationTime>${desde}</generationTime><expirationTime>${hasta}</expirationTime></header><service>${servicio}</service></loginTicketRequest>`;
}

// Firma el pedido de acceso (CMS / PKCS#7 con el contenido adentro).
export function firmar(xml: string, certificadoPem: string, clavePem: string) {
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(xml, "utf8");
  const certificado = forge.pki.certificateFromPem(certificadoPem);
  p7.addCertificate(certificado);
  p7.addSigner({
    key: forge.pki.privateKeyFromPem(clavePem),
    certificate: certificado,
    digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime }, // forge pone la hora actual
    ],
  });
  p7.sign();
  return forge.util.encode64(forge.asn1.toDer(p7.toAsn1()).getBytes());
}

export const sobreLogin = (cmsBase64: string) =>
  `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:wsaa="http://wsaa.view.sua.dvadac.desein.afip.gov"><soapenv:Header/><soapenv:Body><wsaa:loginCms><wsaa:in0>${cmsBase64}</wsaa:in0></wsaa:loginCms></soapenv:Body></soapenv:Envelope>`;

export type Acceso = { token: string; sign: string; vence: string };

export function leerLogin(respuesta: string): Acceso | { error: string } {
  const falla = etiqueta(respuesta, "faultstring");
  if (falla) return { error: desescapar(falla).trim() };
  const ret = etiqueta(respuesta, "loginCmsReturn");
  if (!ret) return { error: "ARCA no devolvió el permiso de acceso." };
  const ticket = desescapar(ret);
  const token = etiqueta(ticket, "token");
  const sign = etiqueta(ticket, "sign");
  const vence = etiqueta(ticket, "expirationTime");
  if (!token || !sign || !vence) return { error: "El permiso de acceso de ARCA vino incompleto." };
  return { token: token.trim(), sign: sign.trim(), vence: new Date(vence.trim()).toISOString() };
}

// ---------------------------------------------------------------------
// WSFEv1
// ---------------------------------------------------------------------
const NS = "http://ar.gov.afip.dif.FEV1/";
export const accionWSFE = (metodo: string) => `${NS}${metodo}`;
const auth = (a: Acceso, cuit: string) => `<ar:Auth><ar:Token>${a.token}</ar:Token><ar:Sign>${a.sign}</ar:Sign><ar:Cuit>${cuit}</ar:Cuit></ar:Auth>`;
const sobre = (cuerpo: string) =>
  `<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:ar="${NS}"><soapenv:Header/><soapenv:Body>${cuerpo}</soapenv:Body></soapenv:Envelope>`;

export const sobreUltimo = (a: Acceso, cuit: string, ptoVta: number, tipo: number) =>
  sobre(`<ar:FECompUltimoAutorizado>${auth(a, cuit)}<ar:PtoVta>${ptoVta}</ar:PtoVta><ar:CbteTipo>${tipo}</ar:CbteTipo></ar:FECompUltimoAutorizado>`);

export const sobreConsultar = (a: Acceso, cuit: string, ptoVta: number, tipo: number, numero: number) =>
  sobre(
    `<ar:FECompConsultar>${auth(a, cuit)}<ar:FeCompConsReq><ar:CbteTipo>${tipo}</ar:CbteTipo><ar:CbteNro>${numero}</ar:CbteNro><ar:PtoVta>${ptoVta}</ar:PtoVta></ar:FeCompConsReq></ar:FECompConsultar>`,
  );

export type Comprobante = {
  ptoVta: number;
  tipo: number;
  numero: number;
  fecha: string; // AAAAMMDD
  total: number;
  docTipo: number;
  docNro: string;
  condicionReceptor: number;
  asociado?: { tipo: number; ptoVta: number; numero: number; cuit: string; fecha: string }; // para notas de crédito
};

// Factura C (o nota C): sin IVA discriminado, todo va como neto.
export function sobreSolicitar(a: Acceso, cuit: string, c: Comprobante) {
  const det = [
    `<ar:Concepto>1</ar:Concepto>`, // productos
    `<ar:DocTipo>${c.docTipo}</ar:DocTipo>`,
    `<ar:DocNro>${escapar(c.docNro || "0")}</ar:DocNro>`,
    `<ar:CbteDesde>${c.numero}</ar:CbteDesde>`,
    `<ar:CbteHasta>${c.numero}</ar:CbteHasta>`,
    `<ar:CbteFch>${c.fecha}</ar:CbteFch>`,
    `<ar:ImpTotal>${importe(c.total)}</ar:ImpTotal>`,
    `<ar:ImpTotConc>0</ar:ImpTotConc>`,
    `<ar:ImpNeto>${importe(c.total)}</ar:ImpNeto>`,
    `<ar:ImpOpEx>0</ar:ImpOpEx>`,
    `<ar:ImpTrib>0</ar:ImpTrib>`,
    `<ar:ImpIVA>0</ar:ImpIVA>`,
    `<ar:MonId>PES</ar:MonId>`,
    `<ar:MonCotiz>1</ar:MonCotiz>`,
    `<ar:CondicionIVAReceptorId>${c.condicionReceptor}</ar:CondicionIVAReceptorId>`,
    c.asociado
      ? `<ar:CbtesAsoc><ar:CbteAsoc><ar:Tipo>${c.asociado.tipo}</ar:Tipo><ar:PtoVta>${c.asociado.ptoVta}</ar:PtoVta><ar:Nro>${c.asociado.numero}</ar:Nro><ar:Cuit>${c.asociado.cuit}</ar:Cuit><ar:CbteFch>${c.asociado.fecha}</ar:CbteFch></ar:CbteAsoc></ar:CbtesAsoc>`
      : "",
  ].join("");
  return sobre(
    `<ar:FECAESolicitar>${auth(a, cuit)}<ar:FeCAEReq><ar:FeCabReq><ar:CantReg>1</ar:CantReg><ar:PtoVta>${c.ptoVta}</ar:PtoVta><ar:CbteTipo>${c.tipo}</ar:CbteTipo></ar:FeCabReq><ar:FeDetReq><ar:FECAEDetRequest>${det}</ar:FECAEDetRequest></ar:FeDetReq></ar:FeCAEReq></ar:FECAESolicitar>`,
  );
}

type Mensaje = { codigo: string; texto: string };
const mensajes = (xml: string | null, contenedor: string, item: string): Mensaje[] =>
  xml ? todas(etiqueta(xml, contenedor) ?? "", item).map((x) => ({ codigo: (etiqueta(x, "Code") ?? "").trim(), texto: desescapar(etiqueta(x, "Msg") ?? "").trim() })) : [];

// Errores generales de cualquier respuesta del WSFEv1 (y fallas SOAP).
export function erroresWSFE(xml: string): Mensaje[] {
  const falla = etiqueta(xml, "faultstring");
  if (falla) return [{ codigo: "soap", texto: desescapar(falla).trim() }];
  return mensajes(xml, "Errors", "Err");
}

export function leerUltimo(xml: string): { numero: number } | { errores: Mensaje[] } {
  const errores = erroresWSFE(xml);
  if (errores.length) return { errores };
  const n = Number(etiqueta(xml, "CbteNro"));
  return Number.isInteger(n) ? { numero: n } : { errores: [{ codigo: "?", texto: "ARCA no dijo cuál fue el último comprobante." }] };
}

export type RespuestaCAE = { aprobado: true; cae: string; vence: string; observaciones: Mensaje[] } | { aprobado: false; errores: Mensaje[]; observaciones: Mensaje[] };

export function leerSolicitud(xml: string): RespuestaCAE {
  const errores = erroresWSFE(xml);
  const det = etiqueta(xml, "FECAEDetResponse");
  const observaciones = mensajes(det, "Observaciones", "Obs");
  const resultado = det ? (etiqueta(det, "Resultado") ?? "").trim() : "";
  const cae = det ? (etiqueta(det, "CAE") ?? "").trim() : "";
  const vence = det ? fechaDeARCA((etiqueta(det, "CAEFchVto") ?? "").trim()) : null;
  if (resultado === "A" && cae && vence) return { aprobado: true, cae, vence, observaciones };
  return { aprobado: false, errores: errores.length || observaciones.length ? errores : [{ codigo: "?", texto: "ARCA rechazó el comprobante sin decir por qué." }], observaciones };
}

// Consulta de un comprobante ya emitido (para recuperar uno que se cortó en el medio).
export function leerConsulta(xml: string): { cae: string; vence: string | null; total: number } | null {
  const r = etiqueta(xml, "ResultGet");
  if (!r) return null;
  const cae = (etiqueta(r, "CodAutorizacion") ?? "").trim();
  if (!cae) return null;
  return { cae, vence: fechaDeARCA((etiqueta(r, "FchVto") ?? "").trim()), total: Number(etiqueta(r, "ImpTotal")) };
}

// Texto para mostrar los errores de ARCA a la persona.
export function explicarErrores(errores: Mensaje[]) {
  if (!errores.length) return "ARCA rechazó el comprobante.";
  return errores.map((e) => (e.codigo && e.codigo !== "?" && e.codigo !== "soap" ? `${e.texto} (código ${e.codigo})` : e.texto)).join(" · ");
}

// ---------------------------------------------------------------------
// QR obligatorio en la factura (RG 4892). La dirección es la que fija la
// resolución (afip.gob.ar), que sigue funcionando con ARCA.
// ---------------------------------------------------------------------
export function urlQR(f: { fecha: string; cuit: string; ptoVta: number; tipo: number; numero: number; total: number; docTipo: number; docNro: string; cae: string }) {
  const datos = {
    ver: 1,
    fecha: fechaDeARCA(f.fecha) ?? f.fecha,
    cuit: Number(f.cuit),
    ptoVta: f.ptoVta,
    tipoCmp: f.tipo,
    nroCmp: f.numero,
    importe: Number(importe(f.total)),
    moneda: "PES",
    ctz: 1,
    tipoDocRec: f.docTipo,
    nroDocRec: Number(f.docNro || 0),
    tipoCodAut: "E",
    codAut: Number(f.cae),
  };
  return `https://www.afip.gob.ar/fe/qr/?p=${Buffer.from(JSON.stringify(datos)).toString("base64")}`;
}

// 00003-00000045
export const numeroFactura = (ptoVta: number, numero: number) => `${String(ptoVta).padStart(5, "0")}-${String(numero).padStart(8, "0")}`;
