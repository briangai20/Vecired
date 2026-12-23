import { describe, expect, it } from "vitest";
import { ABRIR_CAJON, bytesTicket, COLUMNAS, cortar, renglonesTicket, sinRaros, type DatosTicket } from "./ticket";

const venta: DatosTicket = {
  comercio: "Mercería La Aguja de Doña Ñata",
  direccion: "San Martín 123",
  numero: 42,
  fecha: "23/12/2026 18:30",
  items: [
    { nombre: "Agujas de coser x10", cantidad: 3, importe: 1200, descuento: 600, promo: "2x1 en agujas" },
    { nombre: "Un producto con un nombre larguísimo que no entra en un solo renglón", cantidad: 1, importe: 1234.5 },
  ],
  total: 2434.5,
  descuento: 600,
  medio: "Efectivo",
  pagaCon: 3000,
  vuelto: 565.5,
};
const texto = (d: DatosTicket, ancho: 58 | 80 = 58) => renglonesTicket(d, ancho).map((r) => r.texto).join("\n");

describe("ticket de la venta", () => {
  it("ningún renglón se pasa del ancho del rollo", () => {
    for (const ancho of [58, 80] as const)
      for (const total of [2434.5, 123456789.99])
        for (const r of renglonesTicket({ ...venta, total }, ancho)) expect(r.texto.length, r.texto).toBeLessThanOrEqual(COLUMNAS[ancho] / (r.grande ? 2 : 1));
  });
  it("lo que va por peso muestra los kilos y el precio por kilo", () => {
    const t = texto({ ...venta, items: [{ nombre: "Queso cremoso", cantidad: 0.235, unidad: "kg", importe: 2901.08, precio: 12345 }] });
    expect(t).toMatch(/0,235 kg de Queso +\$ 2\.901,08/);
    expect(t).toContain("  $ 12.345/kg");
    expect(t).not.toContain("c/u");
  });
  it("muestra el precio de lista, la promo, el total y el vuelto", () => {
    const t = texto(venta);
    expect(t).toContain("3 x Agujas de coser x10  $ 1.800");
    expect(t).toMatch(/2x1 en agujas +-\$ 600/);
    expect(t).toMatch(/TOTAL +\$ 2\.434,50/);
    expect(t).toMatch(/Vuelto +\$ 565,50/);
    expect(t).toContain("N.º 00042");
    expect(t).toContain("No válido como factura");
  });
  it("con redondeo muestra lo que se descontó y lo que se paga", () => {
    const t = texto({ ...venta, total: 2901.08, absorbido: 1.08 });
    expect(t).toMatch(/Redondeo a tu favor +-\$ 1,08/);
    expect(t).toMatch(/Pagás +\$ 2\.900/);
  });
  it("sin internet avisa que falta el número", () => {
    expect(texto({ ...venta, numero: null })).toContain("Sin número");
  });
  it("corta por palabras y parte las que no entran", () => {
    expect(cortar("uno dos tres", 7)).toEqual(["uno dos", "tres"]);
    expect(cortar("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
  });
});

describe("directo a la impresora", () => {
  it("va sin acentos ni símbolos raros, con el mismo largo de renglón", () => {
    expect(sinRaros("¡Añadí N.º 5 a $\u00a01.000!")).toBe(" Anadi N.o 5 a $ 1.000!");
    expect(sinRaros("🧵")).toMatch(/^\?+$/);
  });
  it("abre el cajón solo cuando se pide", () => {
    const con = [...bytesTicket([{ texto: "hola" }], { cajon: true })];
    const sin = [...bytesTicket([{ texto: "hola" }])];
    expect(con.slice(2, 2 + ABRIR_CAJON.length)).toEqual(ABRIR_CAJON);
    expect(con.length - sin.length).toBe(ABRIR_CAJON.length);
    expect(sin.join(",")).toContain([..."hola"].map((c) => c.charCodeAt(0)).join(","));
  });
});
