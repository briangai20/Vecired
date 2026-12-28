import { describe, expect, it } from "vitest";
import {
  etiqueta,
  firmar,
  explicarErrores,
  fechaARCA,
  importe,
  leerConsulta,
  leerLogin,
  leerSolicitud,
  leerUltimo,
  numeroFactura,
  pedidoAcceso,
  sobreSolicitar,
  urlQR,
} from "./piezas";

const acceso = { token: "TOK", sign: "SIG", vence: "2026-12-18T23:00:00.000Z" };

describe("utilidades", () => {
  it("fecha en hora argentina (a las 23 h de Argentina ya es otro día en UTC)", () => {
    expect(fechaARCA(new Date("2026-12-19T02:30:00Z"))).toBe("20261218");
    expect(fechaARCA(new Date("2026-12-19T03:30:00Z"))).toBe("20261219");
  });
  it("importe con dos decimales", () => {
    expect(importe(1234.5)).toBe("1234.50");
    expect(importe(0.1 + 0.2)).toBe("0.30");
  });
  it("lee etiquetas con o sin prefijo", () => {
    expect(etiqueta("<a:CAE>123</a:CAE>", "CAE")).toBe("123");
    expect(etiqueta("<CAE>9</CAE>", "CAE")).toBe("9");
    expect(etiqueta("<x/>", "CAE")).toBeNull();
  });
  it("número de factura con punto de venta", () => {
    expect(numeroFactura(3, 45)).toBe("00003-00000045");
  });
});

describe("WSAA", () => {
  it("el pedido de acceso dura 20 minutos alrededor de ahora", () => {
    const tra = pedidoAcceso("wsfe", new Date("2026-12-18T12:00:00Z"));
    expect(tra).toContain("<service>wsfe</service>");
    expect(tra).toContain("<generationTime>2026-12-18T11:50:00.000Z</generationTime>");
    expect(tra).toContain("<expirationTime>2026-12-18T12:10:00.000Z</expirationTime>");
  });
  it("lee el ticket de acceso (viene escapado adentro de la respuesta)", () => {
    const ticket = `<?xml version="1.0"?><loginTicketResponse><header><expirationTime>2026-12-19T00:00:00.000-03:00</expirationTime></header><credentials><token>T1</token><sign>S1</sign></credentials></loginTicketResponse>`;
    const esc = ticket.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const r = leerLogin(`<soapenv:Envelope><soapenv:Body><loginCmsResponse><loginCmsReturn>${esc}</loginCmsReturn></loginCmsResponse></soapenv:Body></soapenv:Envelope>`);
    expect(r).toEqual({ token: "T1", sign: "S1", vence: "2026-12-19T03:00:00.000Z" });
  });
  it("devuelve el error de ARCA", () => {
    expect(leerLogin("<soapenv:Fault><faultstring>El CEE ya posee un TA valido</faultstring></soapenv:Fault>")).toEqual({ error: "El CEE ya posee un TA valido" });
  });
});

describe("WSFEv1", () => {
  it("arma la Factura C a consumidor final", () => {
    const x = sobreSolicitar(acceso, "20123456786", { ptoVta: 3, tipo: 11, numero: 46, fecha: "20261218", total: 1500, docTipo: 99, docNro: "0", condicionReceptor: 5 });
    expect(x).toContain("<ar:Cuit>20123456786</ar:Cuit>");
    expect(x).toContain("<ar:PtoVta>3</ar:PtoVta><ar:CbteTipo>11</ar:CbteTipo>");
    expect(x).toContain("<ar:CbteDesde>46</ar:CbteDesde><ar:CbteHasta>46</ar:CbteHasta>");
    expect(x).toContain("<ar:ImpTotal>1500.00</ar:ImpTotal><ar:ImpTotConc>0</ar:ImpTotConc><ar:ImpNeto>1500.00</ar:ImpNeto>");
    expect(x).toContain("<ar:ImpIVA>0</ar:ImpIVA><ar:MonId>PES</ar:MonId><ar:MonCotiz>1</ar:MonCotiz><ar:CondicionIVAReceptorId>5</ar:CondicionIVAReceptorId>");
    expect(x).not.toContain("CbtesAsoc");
  });
  it("arma la Factura A con el IVA por alícuota y lo exento aparte", () => {
    const x = sobreSolicitar(acceso, "30711111118", {
      ptoVta: 3,
      tipo: 1,
      numero: 1,
      fecha: "20261228",
      total: 2615,
      docTipo: 80,
      docNro: "20123456786",
      condicionReceptor: 1,
      alicuotas: [
        { alicuota: "21", base: 1000, iva: 210 },
        { alicuota: "10.5", base: 1000, iva: 105 },
        { alicuota: "exento", base: 300, iva: 0 },
      ],
    });
    expect(x).toContain("<ar:ImpTotal>2615.00</ar:ImpTotal><ar:ImpTotConc>0</ar:ImpTotConc><ar:ImpNeto>2000.00</ar:ImpNeto><ar:ImpOpEx>300.00</ar:ImpOpEx><ar:ImpTrib>0</ar:ImpTrib><ar:ImpIVA>315.00</ar:ImpIVA>");
    expect(x).toContain(
      "<ar:Iva><ar:AlicIva><ar:Id>5</ar:Id><ar:BaseImp>1000.00</ar:BaseImp><ar:Importe>210.00</ar:Importe></ar:AlicIva><ar:AlicIva><ar:Id>4</ar:Id><ar:BaseImp>1000.00</ar:BaseImp><ar:Importe>105.00</ar:Importe></ar:AlicIva></ar:Iva></ar:FECAEDetRequest>",
    );
  });
  it("la nota de crédito B lleva primero la factura asociada y después el IVA (el orden que pide ARCA)", () => {
    const x = sobreSolicitar(acceso, "30711111118", {
      ptoVta: 3,
      tipo: 8,
      numero: 1,
      fecha: "20261228",
      total: 121,
      docTipo: 99,
      docNro: "0",
      condicionReceptor: 5,
      alicuotas: [{ alicuota: "21", base: 100, iva: 21 }],
      asociado: { tipo: 6, ptoVta: 3, numero: 9, cuit: "30711111118", fecha: "20261228" },
    });
    expect(x).toMatch(/<\/ar:CbtesAsoc><ar:Iva>/);
  });
  it("todo exento: sin bloque de IVA", () => {
    const x = sobreSolicitar(acceso, "30711111118", { ptoVta: 3, tipo: 6, numero: 1, fecha: "20261228", total: 300, docTipo: 99, docNro: "0", condicionReceptor: 5, alicuotas: [{ alicuota: "exento", base: 300, iva: 0 }] });
    expect(x).toContain("<ar:ImpNeto>0.00</ar:ImpNeto><ar:ImpOpEx>300.00</ar:ImpOpEx>");
    expect(x).not.toContain("<ar:Iva>");
  });
  it("la nota de crédito lleva la factura asociada", () => {
    const x = sobreSolicitar(acceso, "20123456786", {
      ptoVta: 3,
      tipo: 13,
      numero: 2,
      fecha: "20261218",
      total: 500,
      docTipo: 99,
      docNro: "0",
      condicionReceptor: 5,
      asociado: { tipo: 11, ptoVta: 3, numero: 46, cuit: "20123456786", fecha: "20261218" },
    });
    expect(x).toContain("<ar:CbteAsoc><ar:Tipo>11</ar:Tipo><ar:PtoVta>3</ar:PtoVta><ar:Nro>46</ar:Nro>");
  });
  it("lee el último comprobante o los errores", () => {
    expect(leerUltimo("<FECompUltimoAutorizadoResult><PtoVta>3</PtoVta><CbteTipo>11</CbteTipo><CbteNro>45</CbteNro></FECompUltimoAutorizadoResult>")).toEqual({ numero: 45 });
    expect(leerUltimo("<Errors><Err><Code>600</Code><Msg>ValidacionDeToken: No aparecio CUIT en lista de relaciones</Msg></Err></Errors>")).toEqual({
      errores: [{ codigo: "600", texto: "ValidacionDeToken: No aparecio CUIT en lista de relaciones" }],
    });
  });
  it("lee el CAE aprobado", () => {
    const xml = `<FeCabResp><Resultado>A</Resultado></FeCabResp><FeDetResp><FECAEDetResponse><Resultado>A</Resultado><CAE>76123456789012</CAE><CAEFchVto>20261228</CAEFchVto></FECAEDetResponse></FeDetResp>`;
    expect(leerSolicitud(xml)).toEqual({ aprobado: true, cae: "76123456789012", vence: "2026-12-28", observaciones: [] });
  });
  it("lee el rechazo con sus observaciones", () => {
    const xml = `<FeDetResp><FECAEDetResponse><Resultado>R</Resultado><Observaciones><Obs><Code>10016</Code><Msg>El numero no es el correlativo</Msg></Obs></Observaciones><CAE></CAE></FECAEDetResponse></FeDetResp>`;
    const r = leerSolicitud(xml);
    expect(r.aprobado).toBe(false);
    if (!r.aprobado) {
      expect(r.observaciones).toEqual([{ codigo: "10016", texto: "El numero no es el correlativo" }]);
      expect(explicarErrores([...r.errores, ...r.observaciones])).toBe("El numero no es el correlativo (código 10016)");
    }
  });
  it("lee la consulta de un comprobante ya emitido", () => {
    expect(leerConsulta("<ResultGet><ImpTotal>1500</ImpTotal><CodAutorizacion>761</CodAutorizacion><FchVto>20261228</FchVto></ResultGet>")).toEqual({ cae: "761", vence: "2026-12-28", total: 1500 });
    expect(leerConsulta("<Errors/>")).toBeNull();
  });
});

describe("QR", () => {
  it("arma el QR con los datos de la factura", () => {
    const u = urlQR({ fecha: "20261218", cuit: "20123456786", ptoVta: 3, tipo: 11, numero: 46, total: 1500, docTipo: 99, docNro: "0", cae: "76123456789012" });
    expect(u.startsWith("https://www.afip.gob.ar/fe/qr/?p=")).toBe(true);
    const datos = JSON.parse(Buffer.from(u.split("p=")[1], "base64").toString());
    expect(datos).toEqual({ ver: 1, fecha: "2026-12-18", cuit: 20123456786, ptoVta: 3, tipoCmp: 11, nroCmp: 46, importe: 1500, moneda: "PES", ctz: 1, tipoDocRec: 99, nroDocRec: 0, tipoCodAut: "E", codAut: 76123456789012 });
  });
});

describe("firma del pedido de acceso", () => {
  it("arma un CMS firmado con el pedido adentro", async () => {
    const forge = (await import("node-forge")).default;
    const par = forge.pki.rsa.generateKeyPair({ bits: 1024 });
    const cert = forge.pki.createCertificate();
    cert.publicKey = par.publicKey;
    cert.serialNumber = "01";
    cert.validity.notBefore = new Date();
    cert.validity.notAfter = new Date(Date.now() + 86_400_000);
    cert.setSubject([{ shortName: "CN", value: "prueba" }]);
    cert.setIssuer([{ shortName: "CN", value: "prueba" }]);
    cert.sign(par.privateKey, forge.md.sha256.create());
    const tra = pedidoAcceso("wsfe");
    const cms = firmar(tra, forge.pki.certificateToPem(cert), forge.pki.privateKeyToPem(par.privateKey));
    const msg = forge.pkcs7.messageFromAsn1(forge.asn1.fromDer(forge.util.decode64(cms))) as unknown as { rawCapture: { content: { value: { value: string }[] } }; certificates: unknown[] };
    expect(msg.certificates).toHaveLength(1);
    expect(forge.util.decode64(cms)).toContain("<service>wsfe</service>");
  });
});
