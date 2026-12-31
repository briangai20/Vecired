import { describe, expect, it } from "vitest";
import { medir, partir, pdfPresupuesto } from "./pdf-presupuesto";
import { estadoPresupuesto, mensajePresupuesto, type DatosPresupuesto } from "./presupuestos";

const base: DatosPresupuesto = {
  numero: 12,
  nombre: "Ana Pérez",
  nota: "Seña del 30 %",
  items: [
    { nombre: "Hilo (negro)", cantidad: 2, precio: 1300 },
    { nombre: "Cinta", cantidad: 1.5, precio: 1000, unidad: "metro" },
  ],
  subtotal: 4100,
  total: 4000,
  medio: "efectivo",
  vence: "2026-12-31",
  fecha: "2026-12-24T12:00:00-03:00",
  comercio: { nombre: "Mercería La Aguja", rubro: "Mercería", direccion: "Independencia 1250", whatsapp: "11 5555 5555", logo: null },
};
const latin = (b: Uint8Array) => Array.from(b, (x) => String.fromCharCode(x)).join("");

describe("estadoPresupuesto", () => {
  const p = { venta: null, cancelado: false, vence: "2026-12-24" };
  it("el último día todavía vale", () => {
    expect(estadoPresupuesto(p, "2026-12-24")).toBe("vigente");
    expect(estadoPresupuesto(p, "2026-12-25")).toBe("vencido");
  });
  it("vendido y cancelado mandan sobre la fecha", () => {
    expect(estadoPresupuesto({ ...p, venta: 3 }, "2027-01-01")).toBe("vendido");
    expect(estadoPresupuesto({ ...p, cancelado: true }, "2026-12-24")).toBe("cancelado");
  });
});

describe("mensajePresupuesto", () => {
  it("lleva productos, descuento, total, vencimiento y enlace", () => {
    const m = mensajePresupuesto(base, "La Aguja", "https://x/presupuesto/abc").replace(/\s/g, " ");
    expect(m).toContain("¡Hola Ana! Te paso el presupuesto N.º 00012 de La Aguja:");
    expect(m).toContain("Hilo (negro): $ 2.600");
    expect(m).toContain("Descuentos: −$ 100");
    expect(m).toContain("*Total: $ 4.000* (precio pagando con efectivo)");
    expect(m).toContain("Vale hasta el 31/12/2026.");
    expect(m).toContain("https://x/presupuesto/abc");
  });
  it("uno larguísimo se corta", () => {
    expect(mensajePresupuesto({ ...base, items: Array.from({ length: 40 }, () => base.items[0]) }, "x", "y")).toContain("y 25 más");
  });
});

describe("pdfPresupuesto", () => {
  it("corta los textos largos sin pasarse del ancho", () => {
    const r = partir("Tornillo autoperforante cabeza hexagonal con arandela de goma", 120, 10);
    expect(r.length).toBeGreaterThan(1);
    expect(r.every((x) => medir(x, 10) <= 120)).toBe(true);
    expect(partir("x".repeat(200), 50, 10).every((x) => medir(x, 10) <= 50)).toBe(true);
  });
  it("cada lugar del índice apunta a su objeto, con y sin logo", () => {
    for (const logo of [null, { bytes: Uint8Array.from([255, 216, 40, 41, 92, 255, 217]), ancho: 10, alto: 20 }]) {
      const t = latin(pdfPresupuesto(base, logo));
      const xref = Number(/startxref\n(\d+)/.exec(t)![1]);
      expect(t.slice(xref, xref + 4)).toBe("xref");
      [...t.slice(xref).matchAll(/(\d{10}) 00000 n/g)].forEach((m, i) => expect(t.slice(Number(m[1]), Number(m[1]) + 8)).toContain(`${i + 1} 0 obj`));
      expect(t).toContain("Hilo \\(negro\\)");
      expect(t.includes("/L Do")).toBe(!!logo);
    }
  });
  it("lleva la X, la leyenda y, si están cargados, los datos fiscales y los códigos", () => {
    const sin = latin(pdfPresupuesto(base));
    expect(sin).toContain("(X) Tj");
    expect(sin).toContain("Documento no v\xe1lido como factura");
    expect(sin).not.toContain("(CUIT:)");
    expect(sin).not.toContain("ART\xcdCULO");
    const fiscal = { razon: "Ana SRL", cuit: "30712345678", condicion: "monotributo" as const, iibb: null, inicio: "2020-03-01" };
    const con = latin(pdfPresupuesto({ ...base, items: [{ ...base.items[0], codigo: "7791234567890" }], comercio: { ...base.comercio, fiscal } }));
    for (const t of ["30-71234567-8", "Responsable monotributo", "01/03/2020", "Ana SRL", "ART\xcdCULO", "7791234567890"]) expect(con).toContain(t);
    expect(con).not.toContain("(Ingresos brutos:)");
  });
  it("muchos productos pasan a otra hoja", () => {
    expect(latin(pdfPresupuesto({ ...base, items: Array.from({ length: 120 }, () => base.items[0]) }))).toMatch(/\/Count [34] /);
  });
});
