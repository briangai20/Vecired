import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { desglosar, type Renglon } from "@/lib/arca/iva";
import { HojaFactura, type DatosHoja } from "@/app/panel/factura/hoja";

const renglones: Renglon[] = [
  { nombre: "Martillo", cantidad: 2, unidad: "unidad", precio: 1210, importe: 2420, iva: "21" },
  { nombre: "Libro", cantidad: 1, unidad: "unidad", precio: 500, importe: 500, iva: "exento" },
];
const base: DatosHoja = {
  tipo: 1,
  numero: "00002-00000001",
  fecha: "2026-12-28",
  total: 2920,
  prueba: false,
  emisor: { razon: "Ferretería", domicilio: "Calle 1", cuit: "30711111118", condicion: "responsable_inscripto", iibb: "1", inicio: "2020-01-01" },
  receptor: { nombre: "Cliente SA", domicilio: "Calle 2", docTipo: 80, docNro: "30711111118", condicion: 1 },
  condicionVenta: "Contado",
  anula: null,
  renglones,
  detalle: "",
  alicuotas: desglosar(renglones, 2920),
  cae: "1",
  caeVence: null,
  qr: "data:,",
};
const texto = (f: Partial<DatosHoja>) => renderToStaticMarkup(createElement(HojaFactura, { f: { ...base, ...f } })).replace(/<[^>]+>/g, "|").replace(/\u00a0/g, " ");

describe("factura impresa", () => {
  it("la A discrimina el IVA y muestra los precios sin IVA", () => {
    const t = texto({});
    expect(t).toContain("Factura A");
    expect(t).toContain("$ 1.000");
    expect(t).toContain("Neto gravado||$ 2.000");
    expect(t).toContain("Exento||$ 500");
    expect(t).toContain("IVA 21 %||$ 420");
    expect(t).not.toContain("Redondeo");
    expect(t).not.toContain("Transparencia");
    expect(t).not.toContain("transición");
  });
  it("la A a un monotributista lleva su leyenda", () => {
    expect(texto({ receptor: { ...base.receptor, condicion: 6 } })).toContain("transición al Régimen General");
  });
  it("la B a consumidor final informa el IVA contenido", () => {
    const t = texto({ tipo: 6, receptor: { nombre: null, domicilio: null, docTipo: 99, docNro: "0", condicion: 5 } });
    expect(t).toContain("Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)");
    expect(t).toContain("IVA Contenido||$ 420");
    expect(t).toContain("$ 2.420");
    expect(t).not.toContain("Neto gravado");
  });
  it("la C no habla de IVA contenido y muestra el redondeo", () => {
    const t = texto({ tipo: 11, total: 2915, alicuotas: [], emisor: { ...base.emisor, condicion: "monotributo" } });
    expect(t).toContain("Responsable monotributo");
    expect(t).toContain("Redondeo");
    expect(t).not.toContain("Transparencia");
  });
});
