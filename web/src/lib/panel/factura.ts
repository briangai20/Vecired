// Datos de la factura (o remito) del proveedor que quedan guardados con cada
// compra (supabase/43_facturas_y_precios_compra.sql). Todo es opcional.

export const COMPROBANTES = [
  { id: "factura_a", nombre: "Factura A" },
  { id: "factura_b", nombre: "Factura B" },
  { id: "factura_c", nombre: "Factura C" },
  { id: "remito", nombre: "Remito" },
  { id: "ticket", nombre: "Ticket" },
  { id: "otro", nombre: "Otro" },
] as const;
export type Comprobante = (typeof COMPROBANTES)[number]["id"];

export const PAGOS = [
  { id: "contado", nombre: "Contado" },
  { id: "cuenta_corriente", nombre: "Cuenta corriente" },
  { id: "transferencia", nombre: "Transferencia" },
  { id: "cheque", nombre: "Cheque" },
  { id: "otro", nombre: "Otro" },
] as const;
export type Pago = (typeof PAGOS)[number]["id"];

export type DatosFactura = {
  comprobante: Comprobante | "";
  numero: string;
  fecha: string; // AAAA-MM-DD
  neto: string;
  iva: string;
  otros_impuestos: string;
  descuento: string;
  total_factura: string;
  pago: Pago | "";
  vence_pago: string;
  nota: string;
};

export const FACTURA_VACIA: DatosFactura = {
  comprobante: "",
  numero: "",
  fecha: "",
  neto: "",
  iva: "",
  otros_impuestos: "",
  descuento: "",
  total_factura: "",
  pago: "",
  vence_pago: "",
  nota: "",
};

// "12.345,60" o "12345.6" → "12345.6"; vacío o inválido → "".
export function montoTexto(v: string): string {
  let s = v.replace(/[$\s]/g, "");
  if (!s) return "";
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? String(Math.round(n * 100) / 100) : "";
}

// Lo que se manda a la base: los montos ya como número en texto.
export function limpiarFactura(d: Partial<DatosFactura>): DatosFactura {
  const t = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const fechaOk = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : "");
  return {
    comprobante: COMPROBANTES.some((c) => c.id === d.comprobante) ? (d.comprobante as Comprobante) : "",
    numero: t(d.numero, 40),
    fecha: fechaOk(d.fecha),
    neto: montoTexto(t(d.neto, 20)),
    iva: montoTexto(t(d.iva, 20)),
    otros_impuestos: montoTexto(t(d.otros_impuestos, 20)),
    descuento: montoTexto(t(d.descuento, 20)),
    total_factura: montoTexto(t(d.total_factura, 20)),
    pago: PAGOS.some((p) => p.id === d.pago) ? (d.pago as Pago) : "",
    vence_pago: fechaOk(d.vence_pago),
    nota: t(d.nota, 500),
  };
}

export const nombreComprobante = (c: string | null) => COMPROBANTES.find((x) => x.id === c)?.nombre ?? null;
export const nombrePago = (p: string | null) => PAGOS.find((x) => x.id === p)?.nombre ?? null;

// Lo que la factura tiene cargado, para saber si mostrarla.
export const tieneFactura = (c: { comprobante: string | null; numero: string | null; fecha: string | null; total_factura: number | null; pago: string | null; nota: string | null }) =>
  !!(c.comprobante || c.numero || c.fecha || c.total_factura != null || c.pago || c.nota);
