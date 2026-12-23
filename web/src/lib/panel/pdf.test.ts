import { describe, expect, it } from "vitest";
import { paraPDF, pdfDeRenglones, renglonesDeTexto } from "./pdf";
import { COLUMNAS } from "./ticket";

const leer = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join("");

describe("PDF del comprobante", () => {
  it("cambia lo que no entra en la tabla de letras y deja los acentos", () => {
    expect(paraPDF("Año −$ 5 → “sí”…")).toBe('Año -$ 5 -> "sí"...');
    expect(paraPDF("pan 🥖")).toBe("pan ?");
  });

  it("cada objeto está donde dice el índice", () => {
    const doc = leer(pdfDeRenglones([{ texto: "Doña Ñata (local)", centro: true, grande: true }, { texto: "Total \\ $ 1.700", negrita: true }]));
    expect(doc.startsWith("%PDF-1.4")).toBe(true);
    const indice = Number(/startxref\n(\d+)/.exec(doc)![1]);
    expect(doc.slice(indice, indice + 4)).toBe("xref");
    const lugares = [...doc.matchAll(/(\d{10}) 00000 n/g)].map((m) => Number(m[1]));
    expect(lugares).toHaveLength(6);
    lugares.forEach((l, i) => expect(doc.slice(l, l + 7)).toBe(`${i + 1} 0 obj`));
    const largo = Number(/\/Length (\d+)/.exec(doc)![1]);
    expect(doc.slice(doc.indexOf("stream\n") + 7).slice(largo, largo + 10)).toBe("\nendstream");
    expect(doc).toContain("(Doña Ñata \\(local\\)) Tj");
    expect(doc).toContain("(Total \\\\ $ 1.700) Tj");
  });

  it("la hoja crece con los renglones", () => {
    const alto = (n: number) => Number(/MediaBox \[0 0 [\d.]+ ([\d.]+)\]/.exec(leer(pdfDeRenglones(Array.from({ length: n }, () => ({ texto: "x" })))))![1]);
    expect(alto(80)).toBeGreaterThan(alto(40));
  });

  it("un texto largo se corta al ancho del papel", () => {
    const r = renglonesDeTexto(`Cierre de caja\n${"palabra ".repeat(30)}\n• Efectivo: $ 10`);
    expect(r[0]).toMatchObject({ texto: "Cierre de caja", negrita: true });
    expect(r.every((x) => x.texto.length <= COLUMNAS[80])).toBe(true);
    expect(r.at(-1)!.texto).toBe("- Efectivo: $ 10");
  });
});
