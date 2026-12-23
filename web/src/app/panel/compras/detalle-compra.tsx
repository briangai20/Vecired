"use client";

import { useConCodigo } from "@/components/panel/codigo";
import { useState, useTransition } from "react";
import { plataExacta } from "@/lib/formato";
import { porUnidad, sumarCantidades, textoCantidad } from "@/lib/panel/peso";
import { compararPedido, cuandoPedido, textoDiferencia, type ItemPedido } from "@/lib/panel/pedidos";
import { FACTURA_VACIA, nombreComprobante, nombrePago, tieneFactura, type DatosFactura } from "@/lib/panel/factura";
import { guardarFactura } from "../gestion-acciones";
import { CamposFactura } from "./campos-factura";

export type Compra = {
  id: number;
  total: number;
  remito: string | null;
  creada_en: string;
  proveedor: string | null;
  comprobante: string | null;
  numero: string | null;
  fecha: string | null;
  neto: number | null;
  iva: number | null;
  otros_impuestos: number | null;
  descuento: number | null;
  total_factura: number | null;
  pago: string | null;
  vence_pago: string | null;
  nota: string | null;
  items: { producto_id?: number | null; nombre: string; cantidad: number; unidad?: string; costo_unitario: number }[];
};

const fechaCorta = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });
// "2026-12-10" → "10/12/2026" (sin pasar por la zona horaria).
const fechaDia = (f: string) => f.split("-").reverse().join("/");

// Una compra de la lista: se abre para ver la factura y lo que trajo. Para
// cambiar los datos de la factura hay que tocar "Editar".
export function DetalleCompra({
  compra: c,
  mostrarProveedor = true,
  pedido,
}: {
  compra: Compra;
  mostrarProveedor?: boolean;
  // El pedido de Qué reponer con el que llegó esta compra.
  pedido?: { en: string; items: ItemPedido[] };
}) {
  const [editando, setEditando] = useState(false);
  const comparado = pedido ? compararPedido(pedido.items, c.items) : null;
  const titulo = [nombreComprobante(c.comprobante), c.numero].filter(Boolean).join(" ");
  return (
    <details className="group py-2 text-sm">
      <summary className="cursor-pointer list-none">
        <div className="flex justify-between gap-2">
          <span className="min-w-0 truncate font-semibold">{mostrarProveedor ? (c.proveedor ?? "Sin proveedor") : titulo || "Compra"}</span>
          <span className="shrink-0 font-bold">{plataExacta(Number(c.total_factura ?? c.total))}</span>
        </div>
        <p className="text-xs text-marino/60">
          {fechaCorta(c.creada_en)} · {sumarCantidades(c.items)}
          {mostrarProveedor && titulo ? ` · ${titulo}` : ""}
          {c.remito ? ` · remito ${c.remito}` : ""}
          {comparado ? (
            comparado.completo ? (
              <span className="text-[#15803d]"> · llegó lo pedido</span>
            ) : (
              <b className="text-[#c2410c]"> · faltó algo del pedido</b>
            )
          ) : null}
          <span className="ml-1 text-[#c2410c] group-open:hidden">· Ver</span>
        </p>
      </summary>

      <div className="mt-2 rounded-xl bg-marino/[0.04] p-3">
        {editando ? (
          <EditarFactura compra={c} listo={() => setEditando(false)} />
        ) : (
          <>
            {tieneFactura(c) || c.remito ? (
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
                <Dato titulo="Comprobante" valor={nombreComprobante(c.comprobante)} />
                <Dato titulo="N.º de factura" valor={c.numero} />
                <Dato titulo="N.º de remito" valor={c.remito} />
                <Dato titulo="Fecha" valor={c.fecha ? fechaDia(c.fecha) : null} />
                <Dato titulo="Forma de pago" valor={nombrePago(c.pago)} />
                <Dato titulo="Vence el pago" valor={c.vence_pago ? fechaDia(c.vence_pago) : null} />
                <Dato titulo="Neto" valor={c.neto != null ? plataExacta(Number(c.neto)) : null} />
                <Dato titulo="IVA" valor={c.iva != null ? plataExacta(Number(c.iva)) : null} />
                <Dato titulo="Percepciones y otros" valor={c.otros_impuestos != null ? plataExacta(Number(c.otros_impuestos)) : null} />
                <Dato titulo="Descuento" valor={c.descuento != null ? plataExacta(Number(c.descuento)) : null} />
                <Dato titulo="Total de la factura" valor={c.total_factura != null ? plataExacta(Number(c.total_factura)) : null} />
                {c.nota ? (
                  <div className="col-span-full">
                    <dt className="text-marino/60">Nota</dt>
                    <dd>{c.nota}</dd>
                  </div>
                ) : null}
              </dl>
            ) : (
              <p className="text-xs text-marino/60">No se cargaron datos de la factura.</p>
            )}
            {pedido && comparado ? <ContraPedido en={pedido.en} c={comparado} /> : null}
            <table className="mt-3 w-full text-xs">
              <thead>
                <tr className="text-left text-marino/60">
                  <th className="pb-1 font-normal">Producto</th>
                  <th className="pb-1 text-right font-normal">Cant.</th>
                  <th className="pb-1 text-right font-normal">Precio c/u</th>
                  <th className="pb-1 text-right font-normal">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-marino/10">
                {c.items.map((i, k) => (
                  <tr key={k}>
                    <td className="py-1 pr-2">{i.nombre}</td>
                    <td className="py-1 text-right whitespace-nowrap">{textoCantidad(i.cantidad, i.unidad)}</td>
                    <td className="py-1 text-right">{plataExacta(Number(i.costo_unitario)) + porUnidad(i.unidad)}</td>
                    <td className="py-1 text-right font-semibold">{plataExacta(Math.round(i.cantidad * Number(i.costo_unitario) * 100) / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-1 text-right text-xs">
              Suma de los productos: <b>{plataExacta(Number(c.total))}</b>
            </p>
            <button type="button" onClick={() => setEditando(true)} className="mt-2 rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5">
              Editar datos de la factura
            </button>
          </>
        )}
      </div>
    </details>
  );
}

// Lo que llegó comparado con lo que se pidió.
function ContraPedido({ en, c }: { en: string; c: ReturnType<typeof compararPedido> }) {
  const reclamar = [...c.faltan, ...c.menos];
  const otros = [...c.mas, ...c.fuera];
  return (
    <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${reclamar.length ? "bg-naranja/10" : "bg-[#15803d]/10 text-[#166534]"}`}>
      <p className="font-semibold">
        {reclamar.length
          ? `Contra el pedido de ${cuandoPedido(en)}: ${reclamar.length === 1 ? "falta 1 producto" : `faltan ${reclamar.length} productos`}`
          : `Llegó todo lo que pediste ${cuandoPedido(en)}.`}
      </p>
      {reclamar.length ? (
        <ul className="mt-1 list-disc pl-4 text-[#9a3412]">
          {reclamar.map((d) => (
            <li key={d.id}>{textoDiferencia(d)}</li>
          ))}
        </ul>
      ) : null}
      {otros.length ? (
        <ul className="mt-1 list-disc pl-4 text-marino/70">
          {otros.map((d) => (
            <li key={d.id}>{textoDiferencia(d)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string | null }) {
  return (
    <div>
      <dt className="text-marino/60">{titulo}</dt>
      <dd className="font-semibold">{valor || "—"}</dd>
    </div>
  );
}

function EditarFactura({ compra: c, listo }: { compra: Compra; listo: () => void }) {
  const texto = (n: number | null) => (n == null ? "" : String(n));
  const [datos, setDatos] = useState<DatosFactura>({
    ...FACTURA_VACIA,
    comprobante: (c.comprobante ?? "") as DatosFactura["comprobante"],
    numero: c.numero ?? "",
    fecha: c.fecha ?? "",
    neto: texto(c.neto),
    iva: texto(c.iva),
    otros_impuestos: texto(c.otros_impuestos),
    descuento: texto(c.descuento),
    total_factura: texto(c.total_factura),
    pago: (c.pago ?? "") as DatosFactura["pago"],
    vence_pago: c.vence_pago ?? "",
    nota: c.nota ?? "",
  });
  const [remito, setRemito] = useState(c.remito ?? "");
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  function guardar() {
    setError(null);
    empezar(async () => {
      try {
        const r = await conCodigo(() => guardarFactura(c.id, remito, datos));
        if (r.error) setError(r.error);
        else listo();
      } catch {
        setError("No se pudo guardar. Revisá la conexión.");
      }
    });
  }

  return (
    <div>
      <CamposFactura datos={datos} remito={remito} cambiar={(x) => setDatos((d) => ({ ...d, ...x }))} cambiarRemito={setRemito} sumaProductos={Number(c.total)} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={guardar} disabled={guardando} className="boton rounded-lg px-4 py-2 text-xs font-semibold">
          {guardando ? "Guardando…" : "Guardar"}
        </button>
        <button type="button" onClick={listo} className="px-2 py-2 text-xs underline">
          Cancelar
        </button>
        {error ? (
          <span role="alert" className="text-xs text-[#a61e1e]">
            {error}
          </span>
        ) : null}
      </div>
    </div>
  );
}
