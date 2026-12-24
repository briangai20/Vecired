import { LogoComercio } from "@/components/logo-comercio";
import { plataExacta } from "@/lib/formato";
import { importe, porUnidad, textoCantidad, vaSuelto } from "@/lib/panel/peso";
import { aclaracionMedio, fechaHecho, fechaVence, numeroPresupuesto, type DatosPresupuesto } from "@/lib/panel/presupuestos";

// El presupuesto como lo ve el cliente, con el logo y los datos del comercio.
// Lo usan el panel y el enlace que se le manda.
export function HojaPresupuesto({ datos: d, sello }: { datos: DatosPresupuesto; sello?: string | null }) {
  const c = d.comercio;
  const aclara = aclaracionMedio(d);
  return (
    <article className="caja hoja p-5 text-sm text-marino sm:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-marino/25 pb-4">
        <div className="flex min-w-0 flex-1 basis-64 items-center gap-3">
          <LogoComercio url={c.logo} nombre={c.nombre} className="h-16 w-16 text-lg" ya />
          <div className="min-w-0">
            <p className="text-lg leading-tight font-black break-words">{c.nombre}</p>
            {c.rubro ? <p className="text-xs text-marino/65">{c.rubro}</p> : null}
            {c.direccion ? <p className="text-xs">{c.direccion}</p> : null}
            {c.whatsapp ? <p className="text-xs">WhatsApp {c.whatsapp}</p> : null}
          </div>
        </div>
        <div className="sm:text-right">
          <h1 className="text-base font-black tracking-wide">PRESUPUESTO</h1>
          <p>
            N.º <b>{numeroPresupuesto(d.numero)}</b>
          </p>
          <p className="text-xs">Fecha: {fechaHecho(d.fecha)}</p>
          <p className="text-xs">
            Vale hasta: <b>{fechaVence(d.vence)}</b>
          </p>
        </div>
      </header>
      {sello ? <p className="mt-3 rounded-lg border-2 border-[#c92a2a] py-1 text-center font-black tracking-widest text-[#c92a2a]">{sello}</p> : null}
      {d.nombre ? (
        <p className="mt-3">
          Para: <b>{d.nombre}</b>
        </p>
      ) : null}
      <table className="mt-3 w-full">
        <thead>
          <tr className="border-b border-marino/20 text-left text-xs text-marino/60">
            <th className="py-1.5 pr-2 font-normal">Cant.</th>
            <th className="py-1.5 pr-2 font-normal">Detalle</th>
            <th className="hidden py-1.5 pr-2 text-right font-normal sm:table-cell print:table-cell">Precio</th>
            <th className="py-1.5 text-right font-normal">Importe</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-marino/10">
          {d.items.map((i, n) => {
            const precio = `${plataExacta(i.precio)}${vaSuelto(i.unidad) ? porUnidad(i.unidad) : ""}`;
            return (
              <tr key={n} className="align-top">
                <td className="py-1.5 pr-2 whitespace-nowrap">{textoCantidad(i.cantidad, i.unidad)}</td>
                <td className="py-1.5 pr-2 break-words">
                  {i.nombre}
                  <span className="block text-xs text-marino/60 sm:hidden print:hidden">{vaSuelto(i.unidad) ? precio : `${precio} c/u`}</span>
                </td>
                <td className="hidden py-1.5 pr-2 text-right whitespace-nowrap sm:table-cell print:table-cell">{precio}</td>
                <td className="py-1.5 text-right whitespace-nowrap">{plataExacta(importe(i.precio, i.cantidad))}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-2 border-t-2 border-marino/25 pt-3 text-right">
        {d.total < d.subtotal ? (
          <p className="text-xs">
            Subtotal {plataExacta(d.subtotal)} · Descuentos −{plataExacta(d.subtotal - d.total)}
          </p>
        ) : null}
        <p className="text-2xl font-black">Total {plataExacta(d.total)}</p>
        {aclara ? <p className="text-xs text-marino/65">{aclara}</p> : null}
      </div>
      {d.nota ? <p className="mt-4 break-words whitespace-pre-line">{d.nota}</p> : null}
      <footer className="mt-5 border-t border-dashed border-marino/30 pt-2 text-center text-[11px] text-marino/60">Los precios valen hasta el {fechaVence(d.vence)}. Presupuesto no válido como factura.</footer>
    </article>
  );
}
