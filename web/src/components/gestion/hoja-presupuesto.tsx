import Image from "next/image";
import { LogoComercio } from "@/components/logo-comercio";
import { plataExacta } from "@/lib/formato";
import { importe, porUnidad, textoCantidad, vaSuelto } from "@/lib/panel/peso";
import { aclaracionMedio, condicionVenta, datosFiscales, entraEnUnaHoja, fechaHecho, fechaVence, numeroPresupuesto, type DatosPresupuesto } from "@/lib/panel/presupuestos";

const CUADRO = "border-[3px] border-[#b9bec8]";

// El presupuesto como lo ve el cliente, con el formato de un comprobante: letra
// X y "Documento no válido como factura", que es lo que pide ARCA para los
// presupuestos (RG 1415). Lo usan el panel y el enlace que se le manda; el PDF
// (lib/panel/pdf-presupuesto.ts) lleva el mismo dibujo.
export function HojaPresupuesto({ datos: d, sello }: { datos: DatosPresupuesto; sello?: string | null }) {
  const c = d.comercio;
  const aclara = aclaracionMedio(d);
  const conCodigo = d.items.some((i) => i.codigo);
  return (
    <article className={`hoja-x ${entraEnUnaHoja(d) ? "" : "hoja-x-larga"} flex flex-col gap-2 bg-white p-3 text-sm text-marino shadow-lg sm:min-h-[60rem] sm:p-6`}>
      <header className={`${CUADRO} grid grid-cols-[auto_1fr] sm:grid-cols-[1fr_auto_1fr] print:grid-cols-[1fr_auto_1fr]`}>
        <div className="col-span-2 min-w-0 p-3 sm:col-span-1 print:col-span-1">
          <div className="mb-2 flex items-center gap-3">
            {c.logo ? (
              <Image src={c.logo} alt={`Logo de ${c.nombre}`} width={256} height={128} loading="eager" className="h-16 w-auto max-w-28 shrink-0 object-contain" />
            ) : (
              <LogoComercio url={null} nombre={c.nombre} className="hoja-x-blanco h-14 w-14 text-lg" />
            )}
            <div className="min-w-0">
              <p className="text-lg leading-tight font-black break-words">{c.nombre}</p>
              {c.rubro ? <p className="text-xs">{c.rubro}</p> : null}
            </div>
          </div>
          <div className="space-y-0.5 text-xs">
            {c.fiscal ? <Dato t="Razón social" v={c.fiscal.razon} /> : null}
            {c.direccion ? <Dato t="Domicilio" v={c.direccion} /> : null}
            {c.whatsapp ? <Dato t="WhatsApp" v={c.whatsapp} /> : null}
          </div>
        </div>
        <div className="flex flex-col items-center border-[#b9bec8] max-sm:border-t-[3px] print:border-t-0">
          <div className="hoja-x-blanco grid h-14 w-14 place-items-center bg-[#6b7280] text-3xl font-black text-white">X</div>
          <div className="hidden w-px flex-1 bg-[#b9bec8] sm:block print:block" />
        </div>
        <div className="min-w-0 border-[#b9bec8] p-3 max-sm:border-t-[3px] print:border-t-0">
          <p className="text-[11px]">Documento no válido como factura</p>
          <h1 className="text-lg font-black tracking-wide">PRESUPUESTO</h1>
          <p className="mb-2 flex flex-wrap gap-x-4">
            <span>{fechaHecho(d.fecha)}</span>
            <span>
              N.º <b>{numeroPresupuesto(d.numero)}</b>
            </span>
          </p>
          <div className="space-y-0.5 text-xs">
            {datosFiscales(c.fiscal).map(([t, v]) => (
              <Dato key={t} t={t} v={v} />
            ))}
          </div>
        </div>
      </header>
      {sello ? <p className="border-2 border-[#c92a2a] py-1 text-center font-black tracking-widest text-[#c92a2a]">{sello}</p> : null}

      <section className={`${CUADRO} grid gap-x-4 gap-y-1 p-3 text-xs sm:grid-cols-2 print:grid-cols-2`}>
        <div className="sm:col-span-2 print:col-span-2">
          <Dato t="Cliente" v={d.nombre ?? "Consumidor final"} />
        </div>
        <Dato t="Condición de venta" v={condicionVenta(d.medio)} />
        <Dato t="Vale hasta" v={fechaVence(d.vence)} />
      </section>

      <section className={`${CUADRO} flex-1`}>
        <table className="w-full text-xs">
          <thead>
            <tr className="bg-[#eceef2] text-left text-[11px]">
              {conCodigo ? <th className="hidden py-2 pl-3 font-bold sm:table-cell print:table-cell">ARTÍCULO</th> : null}
              <th className="py-2 pl-3 font-bold">DETALLE</th>
              <th className="py-2 pl-3 text-right font-bold">CANT.</th>
              <th className="hidden py-2 pl-3 text-right font-bold sm:table-cell print:table-cell">PRECIO</th>
              <th className="py-2 pr-3 pl-3 text-right font-bold">TOTAL</th>
            </tr>
          </thead>
          <tbody>
            {d.items.map((i, n) => {
              const precio = `${plataExacta(i.precio)}${vaSuelto(i.unidad) ? porUnidad(i.unidad) : ""}`;
              return (
                <tr key={n} className="break-inside-avoid align-top">
                  {conCodigo ? <td className="hidden py-1 pl-3 sm:table-cell print:table-cell">{i.codigo}</td> : null}
                  <td className="py-1 pl-3 [overflow-wrap:anywhere]">
                    {i.nombre}
                    <span className="block text-marino/60 sm:hidden print:hidden">{vaSuelto(i.unidad) ? precio : `${precio} c/u`}</span>
                  </td>
                  <td className="py-1 pl-3 text-right whitespace-nowrap">{textoCantidad(i.cantidad, i.unidad)}</td>
                  <td className="hidden py-1 pl-3 text-right whitespace-nowrap sm:table-cell print:table-cell">{precio}</td>
                  <td className="py-1 pr-3 pl-3 text-right whitespace-nowrap">{plataExacta(importe(i.precio, i.cantidad))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className={`${CUADRO} grid break-inside-avoid sm:grid-cols-[1fr_19rem] print:grid-cols-[1fr_19rem]`}>
        <div className="flex min-w-0 flex-col justify-between gap-3 p-3 text-xs">
          <p className="[overflow-wrap:anywhere] whitespace-pre-line">{d.nota}</p>
          <p>Los precios valen hasta el {fechaVence(d.vence)}.</p>
        </div>
        <div className="flex flex-col justify-between border-[#b9bec8] max-sm:border-t-[3px] sm:min-h-32 sm:border-l-[3px] print:min-h-32 print:border-t-0 print:border-l-[3px]">
          <dl className="space-y-1 p-3 text-xs">
            <Monto t="SUBTOTAL" v={plataExacta(d.subtotal)} />
            {d.total < d.subtotal ? <Monto t="DESCUENTOS" v={`−${plataExacta(d.subtotal - d.total)}`} /> : null}
          </dl>
          <div className="border-t-[3px] border-[#b9bec8] bg-[#eceef2] px-3 py-2">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3 font-black">
              <span>TOTAL</span>
              <span className="text-xl">{plataExacta(d.total)}</span>
            </p>
            {aclara ? <p className="text-right text-[11px]">{aclara}</p> : null}
          </div>
        </div>
      </section>
    </article>
  );
}

const Dato = ({ t, v }: { t: string; v: string }) => (
  <p className="[overflow-wrap:anywhere]">
    <b>{t}:</b> {v}
  </p>
);

const Monto = ({ t, v }: { t: string; v: string }) => (
  <div className="flex justify-between gap-3">
    <dt className="font-bold">{t}</dt>
    <dd>{v}</dd>
  </div>
);
