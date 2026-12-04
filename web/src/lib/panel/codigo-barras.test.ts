import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { prepareZXingModule, readBarcodes } from "zxing-wasm/reader";
import { barras, codigoDeBarras, verificadorEan } from "./codigo-barras";

// Se dibuja el código como imagen y se lee con zxing, el mismo lector que usa
// la cámara del mostrador: si lo lee igual, la pistola de la caja también.
beforeAll(async () => {
  const wasm = resolve(createRequire(import.meta.url).resolve("zxing-wasm/reader"), "../../../reader/zxing_reader.wasm");
  await prepareZXingModule({ overrides: { wasmBinary: new Uint8Array(readFileSync(wasm)).buffer }, fireImmediately: true });
});

const ESCALA = 3;
const ALTO = 60;
function imagen(modulos: string) {
  const conMargen = "0".repeat(12) + modulos + "0".repeat(12);
  const ancho = conMargen.length * ESCALA;
  const data = new Uint8ClampedArray(ancho * ALTO * 4).fill(255);
  for (let y = 0; y < ALTO; y++)
    for (let x = 0; x < ancho; x++)
      if (conMargen[Math.floor(x / ESCALA)] === "1") data.fill(0, (y * ancho + x) * 4, (y * ancho + x) * 4 + 3);
  return { data, width: ancho, height: ALTO, colorSpace: "srgb" } as ImageData;
}
async function leer(codigo: string) {
  const c = codigoDeBarras(codigo);
  if (!c) return null;
  const [r] = await readBarcodes(imagen(c.modulos), { tryHarder: true, formats: [] });
  return r ? { texto: r.text, formato: r.format } : null;
}

describe("verificadorEan", () => {
  it("calcula el último número de un EAN", () => {
    expect(verificadorEan("779000000000")).toBe("3");
    expect(verificadorEan("400638133393")).toBe("1");
    expect(verificadorEan("9638507")).toBe("4");
  });
});

describe("codigoDeBarras se lee con el lector", () => {
  it("EAN-13", async () => {
    expect(await leer("7790000000003")).toEqual({ texto: "7790000000003", formato: "EAN13" });
    expect(await leer("4006381333931")).toEqual({ texto: "4006381333931", formato: "EAN13" });
  });
  it("EAN-8", async () => {
    expect(await leer("96385074")).toEqual({ texto: "96385074", formato: "EAN8" });
  });
  it("UPC-A (12 números)", async () => {
    expect(codigoDeBarras("036000291452")?.tipo).toBe("EAN-13");
    expect((await leer("036000291452"))?.texto).toMatch(/^0?036000291452$/);
  });
  it("Code 128 con letras, números y signos", async () => {
    for (const c of ["MER-001", "A1", "Botón 15", "12345", "123456", "AB123456789", "x", "PROD 77/3"]) {
      const esperado = codigoDeBarras(c) ? { texto: c, formato: "Code128" } : null;
      expect(await leer(c), c).toEqual(esperado);
    }
  });
  it("un EAN con el verificador mal se escribe igual, como Code 128", async () => {
    expect(codigoDeBarras("7790000000002")?.tipo).toBe("Code 128");
    expect(await leer("7790000000002")).toEqual({ texto: "7790000000002", formato: "Code128" });
  });
});

describe("casos sin código", () => {
  it("vacío, con tildes o muy largo", () => {
    expect(codigoDeBarras(null)).toBeNull();
    expect(codigoDeBarras("  ")).toBeNull();
    expect(codigoDeBarras("Botón")).toBeNull();
    expect(codigoDeBarras("x".repeat(31))).toBeNull();
  });
});

describe("barras", () => {
  it("junta las barras seguidas", () => {
    expect(barras("0110100111")).toEqual([
      { x: 1, ancho: 2 },
      { x: 4, ancho: 1 },
      { x: 7, ancho: 3 },
    ]);
  });
});
