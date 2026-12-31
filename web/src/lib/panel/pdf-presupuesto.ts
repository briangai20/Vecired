import { plataExacta } from "@/lib/formato";
import { paraPDF } from "./pdf";
import { importe, porUnidad, textoCantidad, vaSuelto } from "./peso";
import { aclaracionMedio, condicionVenta, datosFiscales, fechaHecho, fechaVence, numeroPresupuesto, type DatosPresupuesto } from "./presupuestos";

// El presupuesto en PDF, en hoja A4 y con el logo del comercio. Hecho acá mismo
// (como lib/panel/pdf.ts), para que también salga en el iPhone.

export type LogoPDF = { bytes: Uint8Array; ancho: number; alto: number }; // JPEG

const [ANCHO, ALTO, MARGEN] = [595, 842, 30];
const DERECHA = ANCHO - MARGEN;

// Cuánto mide cada letra de Helvetica (milésimos del cuerpo), del espacio a la "~".
const MEDIDAS = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667,
  556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722,
  500, 500, 500, 334, 260, 334, 584,
];
const MIDE_IGUAL = /^[-$0-9A-Z.,\s\xa0]*$/; // en negrita, los números y casi todas las mayúsculas miden lo mismo
export function medir(texto: string, cuerpo: number, negrita = false) {
  let t = 0;
  for (const c of paraPDF(texto).normalize("NFD").replace(/[\u0300-\u036f]/g, "")) t += c === "\xa0" ? 278 : c === "º" ? 365 : (MEDIDAS[c.charCodeAt(0) - 32] ?? 556);
  return (t * cuerpo * (negrita && !MIDE_IGUAL.test(texto) ? 1.07 : 1)) / 1000;
}

// Corta en renglones que entren en el ancho (respeta los que ya venían cortados).
export function partir(texto: string, ancho: number, cuerpo: number, negrita = false): string[] {
  return texto.split("\n").flatMap((parrafo) => {
    const salida: string[] = [];
    let actual = "";
    for (let palabra of parrafo.trim().split(/\s+/)) {
      if (actual && medir(`${actual} ${palabra}`, cuerpo, negrita) > ancho) {
        salida.push(actual);
        actual = "";
      }
      while (palabra.length > 1 && medir(palabra, cuerpo, negrita) > ancho) {
        let n = palabra.length - 1;
        while (n > 1 && medir(palabra.slice(0, n), cuerpo, negrita) > ancho) n--;
        salida.push(palabra.slice(0, n));
        palabra = palabra.slice(n);
      }
      actual = actual ? `${actual} ${palabra}` : palabra;
    }
    return [...salida, actual];
  });
}

const num = (n: number) => String(Math.round(n * 100) / 100);
const escapar = (t: string) => paraPDF(t).replace(/[\\()]/g, (c) => `\\${c}`);

export function pdfPresupuesto(d: DatosPresupuesto, logo: LogoPDF | null = null): Uint8Array<ArrayBuffer> {
  const paginas: string[][] = [];
  let hoja: string[] = [];
  let y = 0; // desde arriba
  const nueva = () => {
    hoja = [];
    paginas.push(hoja);
    y = MARGEN;
  };
  type Estilo = { negrita?: boolean; derecha?: boolean; tono?: number };
  const texto = (t: string, x: number, base: number, cuerpo: number, o: Estilo = {}) =>
    hoja.push(`BT ${o.tono ?? 0} g /${o.negrita ? "N" : "H"} ${num(cuerpo)} Tf ${num(o.derecha ? x - medir(t, cuerpo, o.negrita) : x)} ${num(ALTO - base)} Td (${escapar(t)}) Tj ET`);
  const cuadro = (x: number, desde: number, ancho: number, alto: number) => hoja.push(`0.72 G 2.2 w ${num(x)} ${num(ALTO - desde - alto)} ${num(ancho)} ${num(alto)} re S`);
  const relleno = (x: number, desde: number, ancho: number, alto: number, tono: number) => hoja.push(`${tono} g ${num(x)} ${num(ALTO - desde - alto)} ${num(ancho)} ${num(alto)} re f`);
  // "Título: valor", en los renglones que hagan falta. Devuelve la última línea usada.
  const dato = (titulo: string, valor: string, x: number, base: number, ancho: number) => {
    const sangria = medir(`${titulo}: `, 9, true) + 2;
    texto(`${titulo}:`, x, base, 9, { negrita: true });
    const lineas = partir(valor, ancho - sangria, 9);
    lineas.forEach((t, n) => texto(t, x + sangria, base + n * 12, 9));
    return base + (lineas.length - 1) * 12;
  };
  const UTIL = DERECHA - MARGEN;
  const [AIRE, HUECO] = [10, 7]; // adentro de cada cuadro y entre uno y otro

  // Encabezado: el comercio, la letra X en el medio, y el número con los datos fiscales.
  nueva();
  const c = d.comercio;
  const medio = ANCHO / 2;
  const LETRA = 38;
  const izquierda = MARGEN + AIRE;
  let x = izquierda;
  let bajo = MARGEN + 8;
  if (logo && logo.ancho > 0 && logo.alto > 0) {
    const escala = Math.min(80 / logo.ancho, 56 / logo.alto);
    const [w, h] = [logo.ancho * escala, logo.alto * escala];
    hoja.push(`q ${num(w)} 0 0 ${num(h)} ${num(x)} ${num(ALTO - bajo - h)} cm /L Do Q`);
    x += w + 10;
    bajo += h;
  }
  const topeIzquierdo = medio - LETRA / 2 - 8;
  let yi = MARGEN + 6;
  for (const t of partir(c.nombre, topeIzquierdo - x, 15, true)) texto(t, x, (yi += 17), 15, { negrita: true });
  if (c.rubro) for (const t of partir(c.rubro, topeIzquierdo - x, 9)) texto(t, x, (yi += 12), 9);
  yi = Math.max(yi, bajo) + 4;
  for (const [t, v] of [["Razón social", c.fiscal?.razon], ["Domicilio", c.direccion], ["WhatsApp", c.whatsapp]]) if (t && v) yi = dato(t, v, izquierda, yi + 13, topeIzquierdo - izquierda);

  const xd = medio + LETRA / 2 + 12;
  texto("Documento no válido como factura", xd, MARGEN + 15, 8.5);
  texto("PRESUPUESTO", xd, MARGEN + 34, 15, { negrita: true });
  texto(fechaHecho(d.fecha), xd, MARGEN + 50, 10);
  texto(`N.º ${numeroPresupuesto(d.numero)}`, xd + 76, MARGEN + 50, 10, { negrita: true });
  let yd = MARGEN + 54;
  for (const [t, v] of datosFiscales(c.fiscal)) yd = dato(t, v, xd, yd + 13, DERECHA - AIRE - xd);

  const altoCabeza = Math.max(yi, yd) + AIRE - MARGEN;
  cuadro(MARGEN, MARGEN, UTIL, altoCabeza);
  relleno(medio - LETRA / 2, MARGEN, LETRA, LETRA, 0.42);
  texto("X", medio - medir("X", 26) / 2, MARGEN + 28, 26, { negrita: true, tono: 1 });
  hoja.push(`0.72 G 0.8 w ${num(medio)} ${num(ALTO - MARGEN - LETRA)} m ${num(medio)} ${num(ALTO - MARGEN - altoCabeza)} l S`);
  y = MARGEN + altoCabeza + HUECO;

  // El cliente.
  const desdeCliente = y;
  y = dato("Cliente", d.nombre ?? "Consumidor final", izquierda, y + 16, UTIL - 2 * AIRE) + 15;
  dato("Condición de venta", condicionVenta(d.medio), izquierda, y, UTIL / 2 - AIRE);
  dato("Vale hasta", fechaVence(d.vence), xd, y, DERECHA - AIRE - xd);
  y += AIRE;
  cuadro(MARGEN, desdeCliente, UTIL, y - desdeCliente);
  y += HUECO;

  // Los productos: el cuadro llega siempre hasta abajo.
  const conCodigo = d.items.some((i) => i.codigo);
  const anchoCodigo = conCodigo ? 82 : 0;
  const [xTotal, xPrecio, xCant] = [DERECHA - AIRE, DERECHA - AIRE - 82, DERECHA - AIRE - 172];
  const xDetalle = izquierda + anchoCodigo;
  const FONDO = ALTO - MARGEN;
  let desdeItems = y;
  const titulos = () => {
    desdeItems = y;
    relleno(MARGEN, y, UTIL, 21, 0.92);
    if (conCodigo) texto("ARTÍCULO", izquierda, y + 14, 8.5, { negrita: true });
    texto("DETALLE", xDetalle, y + 14, 8.5, { negrita: true });
    texto("CANT.", xCant, y + 14, 8.5, { negrita: true, derecha: true });
    texto("PRECIO", xPrecio, y + 14, 8.5, { negrita: true, derecha: true });
    texto("TOTAL", xTotal, y + 14, 8.5, { negrita: true, derecha: true });
    y += 25;
  };
  const cerrar = (hasta: number) => cuadro(MARGEN, desdeItems, UTIL, hasta - desdeItems);
  titulos();
  for (const i of d.items) {
    const nombre = partir(i.nombre, xCant - 58 - xDetalle, 9.5);
    const codigo = i.codigo ? partir(i.codigo, anchoCodigo - 6, 9) : [];
    const alto = Math.max(nombre.length, codigo.length) * 12 + 4;
    if (y + alto > FONDO - 4) {
      cerrar(FONDO);
      nueva();
      titulos();
    }
    const base = y + 11;
    codigo.forEach((t, n) => texto(t, izquierda, base + n * 12, 9));
    nombre.forEach((t, n) => texto(t, xDetalle, base + n * 12, 9.5));
    texto(textoCantidad(i.cantidad, i.unidad), xCant, base, 9.5, { derecha: true });
    texto(`${plataExacta(i.precio)}${vaSuelto(i.unidad) ? porUnidad(i.unidad) : ""}`, xPrecio, base, 9.5, { derecha: true });
    texto(plataExacta(importe(i.precio, i.cantidad)), xTotal, base, 9.5, { derecha: true });
    y += alto;
  }

  // Abajo de todo: las aclaraciones y los totales.
  const xTotales = DERECHA - 230;
  const anchoNota = xTotales - izquierda - AIRE;
  let nota = d.nota ? partir(d.nota, anchoNota, 9) : [];
  if (nota.length > 30) nota = partir(d.nota!.replace(/\s+/g, " "), anchoNota, 9);
  const aclara = aclaracionMedio(d);
  const altoFinal = aclara ? 46 : 32;
  const altoPie = Math.max(110, nota.length * 12 + 42);
  let desdePie = FONDO - altoPie;
  if (y > desdePie - HUECO) {
    cerrar(FONDO);
    nueva();
    desdePie = y;
  } else cerrar(desdePie - HUECO);
  nota.forEach((t, n) => texto(t, izquierda, desdePie + 17 + n * 12, 9));
  texto(`Los precios valen hasta el ${fechaVence(d.vence)}.`, izquierda, desdePie + altoPie - 10, 9);
  const izqTotales = xTotales + AIRE;
  texto("SUBTOTAL", izqTotales, desdePie + 18, 9, { negrita: true });
  texto(plataExacta(d.subtotal), xTotal, desdePie + 18, 9.5, { derecha: true });
  if (d.total < d.subtotal) {
    texto("DESCUENTOS", izqTotales, desdePie + 34, 9, { negrita: true });
    texto(`-${plataExacta(d.subtotal - d.total)}`, xTotal, desdePie + 34, 9.5, { derecha: true });
  }
  const desdeTotal = desdePie + altoPie - altoFinal;
  relleno(xTotales, desdeTotal, DERECHA - xTotales, altoFinal, 0.92);
  texto("TOTAL", izqTotales, desdeTotal + 21, 12, { negrita: true });
  texto(plataExacta(d.total), xTotal, desdeTotal + 22, 15, { negrita: true, derecha: true });
  if (aclara) texto(aclara, xTotal, desdeTotal + 37, 8.5, { derecha: true });
  cuadro(MARGEN, desdePie, UTIL, altoPie);
  cuadro(xTotales, desdePie, DERECHA - xTotales, altoPie);
  cuadro(xTotales, desdeTotal, DERECHA - xTotales, altoFinal);
  if (paginas.length > 1)
    paginas.forEach((p, n) => {
      hoja = p;
      texto(`Presupuesto N.º ${numeroPresupuesto(d.numero)} · Hoja ${n + 1} de ${paginas.length}`, DERECHA, ALTO - 16, 8, { derecha: true });
    });

  // El archivo. Todo con letras de un byte (la foto también), así los lugares quedan bien contados.
  const dibujos = paginas.map((p) => p.join("\n"));
  const primera = logo ? 6 : 5;
  const recursos = `<< /Font << /H 3 0 R /N 4 0 R >>${logo ? " /XObject << /L 5 0 R >>" : ""} >>`;
  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${dibujos.map((_, n) => `${primera + n * 2} 0 R`).join(" ")}] /Count ${dibujos.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    ...(logo
      ? [`<< /Type /XObject /Subtype /Image /Width ${logo.ancho} /Height ${logo.alto} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${logo.bytes.length} >>\nstream\n${Array.from(logo.bytes, (b) => String.fromCharCode(b)).join("")}\nendstream`]
      : []),
    ...dibujos.flatMap((dib, n) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources ${recursos} /Contents ${primera + n * 2 + 1} 0 R >>`,
      `<< /Length ${dib.length} >>\nstream\n${dib}\nendstream`,
    ]),
  ];
  let doc = "%PDF-1.4\n";
  const lugares = objetos.map((o, i) => {
    const l = doc.length;
    doc += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return l;
  });
  const indice = doc.length;
  doc += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${lugares.map((l) => `${String(l).padStart(10, "0")} 00000 n \n`).join("")}`;
  doc += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF\n`;
  return Uint8Array.from(doc, (ch) => ch.charCodeAt(0));
}
