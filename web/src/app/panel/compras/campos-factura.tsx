"use client";

import { plataExacta } from "@/lib/formato";
import { COMPROBANTES, montoTexto, PAGOS, type DatosFactura } from "@/lib/panel/factura";

// Los datos de la factura del proveedor (todos opcionales). Se usan al cargar
// la compra y al corregirla después.
export function CamposFactura({
  datos,
  remito,
  cambiar,
  cambiarRemito,
  sumaProductos,
}: {
  datos: DatosFactura;
  remito: string;
  cambiar: (c: Partial<DatosFactura>) => void;
  cambiarRemito: (r: string) => void;
  sumaProductos?: number; // para compararla con el total de la factura
}) {
  const total = Number(montoTexto(datos.total_factura) || NaN);
  const neto = Number(montoTexto(datos.neto) || 0);
  const calculado = neto + Number(montoTexto(datos.iva) || 0) + Number(montoTexto(datos.otros_impuestos) || 0) - Number(montoTexto(datos.descuento) || 0);
  const monto = (k: "neto" | "iva" | "otros_impuestos" | "descuento" | "total_factura", titulo: string, ayuda?: string) => (
    <label className="text-xs">
      {titulo}
      <input
        value={datos[k]}
        onChange={(e) => cambiar({ [k]: e.target.value })}
        inputMode="decimal"
        placeholder={ayuda ?? "$ 0"}
        className="campo mt-1 py-1.5"
      />
    </label>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs">
          Comprobante
          <select value={datos.comprobante} onChange={(e) => cambiar({ comprobante: e.target.value as DatosFactura["comprobante"] })} className="campo mt-1 py-1.5">
            <option value="">—</option>
            {COMPROBANTES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          N.º de factura
          <input value={datos.numero} onChange={(e) => cambiar({ numero: e.target.value })} maxLength={40} placeholder="0003-00001290" className="campo mt-1 py-1.5" />
        </label>
        <label className="text-xs">
          N.º de remito
          <input value={remito} onChange={(e) => cambiarRemito(e.target.value)} maxLength={40} placeholder="0001-00004512" className="campo mt-1 py-1.5" />
        </label>
        <label className="text-xs">
          Fecha de la factura
          <input type="date" value={datos.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} className="campo mt-1 py-1.5" />
        </label>
        <label className="text-xs">
          Forma de pago
          <select value={datos.pago} onChange={(e) => cambiar({ pago: e.target.value as DatosFactura["pago"] })} className="campo mt-1 py-1.5">
            <option value="">—</option>
            {PAGOS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs">
          Vence el pago
          <input type="date" value={datos.vence_pago} onChange={(e) => cambiar({ vence_pago: e.target.value })} className="campo mt-1 py-1.5" />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {monto("neto", "Neto / subtotal")}
        {monto("iva", "IVA")}
        {monto("otros_impuestos", "Percepciones y otros")}
        {monto("descuento", "Descuento")}
        {monto("total_factura", "Total de la factura")}
      </div>
      {neto > 0 && !datos.total_factura ? (
        <p className="text-xs text-marino/65">
          Neto + IVA + otros − descuento = <b>{plataExacta(calculado)}</b>.{" "}
          <button type="button" onClick={() => cambiar({ total_factura: String(Math.round(calculado * 100) / 100) })} className="font-semibold underline">
            Usarlo como total
          </button>
        </p>
      ) : null}
      {sumaProductos != null && sumaProductos > 0 && Number.isFinite(total) && Math.abs(total - sumaProductos) >= 1 ? (
        <p className="rounded-lg bg-naranja/10 px-3 py-2 text-xs">
          La factura dice <b>{plataExacta(total)}</b> y los productos cargados suman <b>{plataExacta(sumaProductos)}</b> (diferencia de {plataExacta(Math.abs(total - sumaProductos))}). Puede ser por el IVA,
          un descuento o un producto que falta: revisalo.
        </p>
      ) : null}
      <label className="block text-xs">
        Nota (opcional)
        <input value={datos.nota} onChange={(e) => cambiar({ nota: e.target.value })} maxLength={500} placeholder="Ej.: faltaron 2 cajas, las trae el jueves" className="campo mt-1 py-1.5" />
      </label>
    </div>
  );
}
