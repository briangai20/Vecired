import { plataExacta } from "@/lib/formato";
import { paraPDF } from "./pdf";
import { importe, porUnidad, textoCantidad, vaSuelto } from "./peso";
import { aclaracionMedio, fechaHecho, fechaVence, numeroPresupuesto, type DatosPresupuesto } from "./presupuestos";

// El presupuesto en PDF, en hoja A4 y con el logo del comercio. Hecho acá mismo
// (como lib/panel/pdf.ts), para que también salga en el iPhone.

export type LogoPDF = { bytes: Uint8Array; ancho: number; alto: number }; // JPEG

const [ANCHO, ALTO, MARGEN] = [595, 842, 42];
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
  const texto = (t: string, x: number, base: number, cuerpo: number, o: { negrita?: boolean; derecha?: boolean; gris?: boolean } = {}) =>
    hoja.push(`BT ${o.gris ? "0.35" : "0"} g /${o.negrita ? "N" : "H"} ${num(cuerpo)} Tf ${num(o.derecha ? x - medir(t, cuerpo, o.negrita) : x)} ${num(ALTO - base)} Td (${escapar(t)}) Tj ET`);
  const raya = (alto: number, grosor = 0.7) => hoja.push(`0.6 G ${grosor} w ${MARGEN} ${num(ALTO - alto)} m ${DERECHA} ${num(ALTO - alto)} l S`);
  const lugar = (alto: number) => {
    if (y + alto <= ALTO - MARGEN) return false;
    nueva();
    return true;
  };

  // Encabezado: a la izquierda el comercio, a la derecha el número y las fechas.
  nueva();
  const c = d.comercio;
  let x = MARGEN;
  let bajo = MARGEN;
  if (logo && logo.ancho > 0 && logo.alto > 0) {
    const escala = Math.min(90 / logo.ancho, 72 / logo.alto);
    const [w, h] = [logo.ancho * escala, logo.alto * escala];
    hoja.push(`q ${num(w)} 0 0 ${num(h)} ${MARGEN} ${num(ALTO - MARGEN - h)} cm /L Do Q`);
    x += w + 14;
    bajo += h;
  }
  const anchoDatos = DERECHA - 170 - x;
  let yd = MARGEN;
  for (const t of partir(c.nombre, anchoDatos, 16, true)) texto(t, x, (yd += 17), 16, { negrita: true });
  for (const dato of [c.rubro, c.direccion, c.whatsapp ? `WhatsApp ${c.whatsapp}` : null]) if (dato) for (const t of partir(dato, anchoDatos, 9.5)) texto(t, x, (yd += 13), 9.5, { gris: true });
  texto("PRESUPUESTO", DERECHA, MARGEN + 15, 15, { negrita: true, derecha: true });
  texto(`N.º ${numeroPresupuesto(d.numero)}`, DERECHA, MARGEN + 32, 11, { derecha: true });
  texto(`Fecha: ${fechaHecho(d.fecha)}`, DERECHA, MARGEN + 47, 9.5, { derecha: true });
  texto(`Vale hasta: ${fechaVence(d.vence)}`, DERECHA, MARGEN + 60, 9.5, { derecha: true });
  y = Math.max(bajo, yd, MARGEN + 60) + 14;
  raya(y, 1.2);
  if (d.nombre) {
    y += 18;
    texto(`Para: ${d.nombre}`, MARGEN, y, 11, { negrita: true });
  }

  // Los productos.
  const [xCant, xDetalle, xPrecio] = [MARGEN, MARGEN + 62, DERECHA - 90];
  const titulos = () => {
    y += 20;
    texto("Cant.", xCant, y, 9, { gris: true });
    texto("Detalle", xDetalle, y, 9, { gris: true });
    texto("Precio", xPrecio, y, 9, { gris: true, derecha: true });
    texto("Importe", DERECHA, y, 9, { gris: true, derecha: true });
    y += 6;
    raya(y);
  };
  titulos();
  for (const i of d.items) {
    const nombre = partir(i.nombre, xPrecio - 95 - xDetalle, 10.5);
    if (lugar(nombre.length * 13 + 8)) titulos();
    const base = y + 15;
    texto(textoCantidad(i.cantidad, i.unidad), xCant, base, 10.5);
    nombre.forEach((t, n) => texto(t, xDetalle, base + n * 13, 10.5));
    texto(`${plataExacta(i.precio)}${vaSuelto(i.unidad) ? porUnidad(i.unidad) : ""}`, xPrecio, base, 10.5, { derecha: true });
    texto(plataExacta(importe(i.precio, i.cantidad)), DERECHA, base, 10.5, { derecha: true });
    y = base + (nombre.length - 1) * 13 + 5;
  }
  lugar(80);
  y += 6;
  raya(y, 1.2);
  if (d.total < d.subtotal) {
    y += 16;
    texto(`Subtotal ${plataExacta(d.subtotal)}`, DERECHA, y, 10.5, { derecha: true });
    y += 14;
    texto(`Descuentos -${plataExacta(d.subtotal - d.total)}`, DERECHA, y, 10.5, { derecha: true });
  }
  y += 24;
  // "Total" y la plata van separados para que la medida de los números sea exacta.
  texto(plataExacta(d.total), DERECHA, y, 18, { negrita: true, derecha: true });
  texto("Total", DERECHA - medir(plataExacta(d.total), 18) - 10, y, 18, { negrita: true, derecha: true });
  const aclara = aclaracionMedio(d);
  if (aclara) texto(aclara, DERECHA, (y += 14), 9.5, { derecha: true, gris: true });
  if (d.nota) {
    y += 12;
    for (const t of partir(d.nota, DERECHA - MARGEN, 10.5)) {
      lugar(16);
      y += 14;
      texto(t, MARGEN, y, 10.5);
    }
  }
  lugar(34);
  y += 26;
  texto(`Los precios valen hasta el ${fechaVence(d.vence)}. Presupuesto no válido como factura.`, MARGEN, y, 9, { gris: true });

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
