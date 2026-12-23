import { COLUMNAS, cortar, type AnchoRollo, type Renglon } from "./ticket";

// Un PDF de verdad hecho acá mismo, sin la impresión del navegador: en el
// iPhone, la app instalada no puede imprimir. Sale en negro pleno y del largo
// justo, con los mismos renglones que el ticket. Acá no hay nada del
// navegador, para poder probarlo.

const PUNTOS_MM = 72 / 25.4;
const MARGEN = 5 * PUNTOS_MM;

// Courier con acentos (WinAnsi): lo que no existe en esa tabla se cambia por algo parecido.
const CAMBIOS: Record<string, string> = { "−": "-", "–": "-", "—": "-", "→": "->", "“": '"', "”": '"', "‘": "'", "’": "'", "…": "...", "•": "-", "✓": "", "\u202f": " " };
export const paraPDF = (t: string) =>
  t
    .normalize("NFC")
    .replace(/[−–—→“”‘’…•✓\u202f]/g, (c) => CAMBIOS[c])
    .replace(/[^\x20-\x7e\xa0-\xff]/gu, "?");

const escapar = (t: string) => t.replace(/[\\()]/g, (c) => `\\${c}`);
const num = (n: number) => String(Math.round(n * 100) / 100);

export function pdfDeRenglones(renglones: Renglon[], ancho: AnchoRollo = 80): Uint8Array<ArrayBuffer> {
  const anchoPt = ancho * PUNTOS_MM;
  const util = anchoPt - 2 * MARGEN;
  const cuerpo = util / COLUMNAS[ancho] / 0.6; // en Courier, cada letra mide 0,6 del cuerpo
  const alto = (r: Renglon) => cuerpo * (r.grande ? 2 : 1) * 1.3;
  const largo = Math.max(anchoPt, renglones.reduce((t, r) => t + alto(r), 0) + 2 * MARGEN);

  let y = largo - MARGEN;
  const partes = ["BT", "0 g"];
  for (const r of renglones) {
    const tam = cuerpo * (r.grande ? 2 : 1);
    y -= alto(r);
    const texto = paraPDF(r.texto);
    const x = MARGEN + (r.centro ? Math.max(0, (util - texto.trim().length * tam * 0.6) / 2) : 0);
    partes.push(`/${r.negrita ? "N" : "C"} ${num(tam)} Tf`, `1 0 0 1 ${num(x)} ${num(y + tam * 0.3)} Tm`, `(${escapar(r.centro ? texto.trim() : texto)}) Tj`);
  }
  partes.push("ET");
  const dibujo = partes.join("\n");

  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(anchoPt)} ${num(largo)}] /Resources << /Font << /C 5 0 R /N 6 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${dibujo.length} >>\nstream\n${dibujo}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>",
  ];
  let doc = "%PDF-1.4\n";
  const lugares = objetos.map((o, i) => {
    const lugar = doc.length;
    doc += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return lugar;
  });
  const indice = doc.length;
  doc += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${lugares.map((l) => `${String(l).padStart(10, "0")} 00000 n \n`).join("")}`;
  doc += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${indice}\n%%EOF\n`;
  // Todas las letras entran en un byte (paraPDF), así los lugares quedan bien contados.
  return Uint8Array.from(doc, (c) => c.charCodeAt(0));
}

// Un texto común (el del cierre de caja) como renglones: el primero, de título.
export function renglonesDeTexto(texto: string, ancho: AnchoRollo = 80): Renglon[] {
  const n = COLUMNAS[ancho];
  const [titulo, ...resto] = texto.split("\n");
  return [
    ...cortar(titulo, n).map((t) => ({ texto: t, negrita: true, centro: true })),
    { texto: "-".repeat(n) },
    ...resto.flatMap((l) => cortar(paraPDF(l), n).map((t) => ({ texto: t }))),
  ];
}
