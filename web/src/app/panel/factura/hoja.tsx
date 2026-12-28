import { ALICUOTAS, sinIVA, sumar, type Desglose, type Renglon } from "@/lib/arca/iva";
import { CONDICIONES_EMISOR, CONDICIONES_RECEPTOR, letraDe, NOMBRE_TIPO, type CondicionEmisor } from "@/lib/arca/tipos";
import { cuitConGuiones } from "@/lib/cuit";
import { plataExacta } from "@/lib/formato";
import { porUnidad, textoCantidad, vaSuelto } from "@/lib/panel/peso";

const DOC: Record<number, string> = { 80: "CUIT", 86: "CUIL", 96: "DNI" };
const CONDICION: Record<number, string> = Object.fromEntries(Object.values(CONDICIONES_RECEPTOR).map((c) => [c.id, c.t]));
const fecha = (f: string) => f.split("-").reverse().join("/");

export type DatosHoja = {
  tipo: number;
  numero: string; // 00003-00000045
  fecha: string;
  total: number;
  prueba: boolean;
  emisor: { razon: string; domicilio: string; cuit: string; condicion: CondicionEmisor; iibb: string | null; inicio: string | null };
  receptor: { nombre: string | null; domicilio: string | null; docTipo: number; docNro: string; condicion: number };
  condicionVenta: string;
  anula: string | null; // "Factura A N.º 00003-00000045"
  renglones: Renglon[]; // vacío: va un solo renglón con "detalle"
  detalle: string;
  alicuotas: Desglose[]; // solo en A y B
  cae: string;
  caeVence: string | null;
  qr: string;
};

// La factura (o nota de crédito) impresa. La A lleva los precios sin IVA y el
// IVA discriminado; la B, precios finales con el IVA contenido informado
// abajo (Ley 27.743); la C, precios finales.
export function HojaFactura({ f }: { f: DatosHoja }) {
  const letra = letraDe(f.tipo);
  const esA = letra === "A";
  const iva = sumar(f.alicuotas);
  const unico = f.alicuotas.length === 1 ? f.alicuotas[0].alicuota : null;
  const neto = (n: number, r: Renglon) => (esA ? sinIVA(n, r.iva) : n);
  // Un redondeo o un tope: la diferencia va a la vista, para que la suma dé.
  const suma = f.renglones.reduce((t, r) => t + neto(r.importe, r), 0);
  const resto = f.renglones.length ? Math.round(((esA ? iva.neto + iva.exento : f.total) - suma) * 100) / 100 : 0;
  return (
    <article className="caja hoja p-5 text-sm text-marino">
      {f.prueba ? <p className="mb-3 rounded-lg border-2 border-[#b45309] py-1 text-center text-xs font-black tracking-widest text-[#b45309]">PRUEBA · SIN VALIDEZ FISCAL</p> : null}
      <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 border-b border-marino/30 pb-3">
        <div className="min-w-0 text-xs">
          <p className="text-sm font-black break-words">{f.emisor.razon}</p>
          <p className="break-words">{f.emisor.domicilio}</p>
          <p>{CONDICIONES_EMISOR[f.emisor.condicion]}</p>
        </div>
        <div className="text-center">
          <div className="grid h-12 w-12 place-items-center rounded-lg border-2 border-marino text-2xl font-black">{letra}</div>
          <p className="mt-0.5 text-[10px]">Cód. {String(f.tipo).padStart(3, "0")}</p>
        </div>
        <div className="min-w-0 text-right text-xs">
          <p className="text-sm font-black">{NOMBRE_TIPO[f.tipo]}</p>
          <p>N.º <span className="whitespace-nowrap">{f.numero}</span></p>
          <p>Fecha {fecha(f.fecha)}</p>
          <p className="whitespace-nowrap">CUIT {cuitConGuiones(f.emisor.cuit)}</p>
          {f.emisor.iibb ? <p>IIBB {f.emisor.iibb}</p> : null}
          {f.emisor.inicio ? <p>Inicio act. {fecha(f.emisor.inicio)}</p> : null}
        </div>
      </header>

      <div className="border-b border-marino/30 py-2 text-xs">
        <p className="break-words">
          <b>Cliente:</b> {f.receptor.nombre ?? (f.receptor.docTipo === 99 ? "Consumidor final" : "—")}
          {DOC[f.receptor.docTipo] ? ` · ${DOC[f.receptor.docTipo]} ${f.receptor.docTipo === 96 ? f.receptor.docNro : cuitConGuiones(f.receptor.docNro)}` : ""}
        </p>
        {f.receptor.domicilio ? (
          <p className="break-words">
            <b>Domicilio:</b> {f.receptor.domicilio}
          </p>
        ) : null}
        <p>
          <b>Condición frente al IVA:</b> {CONDICION[f.receptor.condicion] ?? "Consumidor final"}
        </p>
        {f.anula ? (
          <p>
            <b>Anula:</b> {f.anula}
          </p>
        ) : (
          <p>
            <b>Condición de venta:</b> {f.condicionVenta}
          </p>
        )}
      </div>

      <table className="mt-2 w-full text-xs">
        <thead>
          <tr className="text-left text-marino/60">
            <th className="pb-1 pr-2 font-normal">Cant.</th>
            <th className="pb-1 font-normal">Detalle</th>
            {esA ? <th className="pb-1 pr-2 text-right font-normal">IVA</th> : null}
            <th className="pb-1 text-right font-normal">{esA ? "Sin IVA" : "Importe"}</th>
          </tr>
        </thead>
        <tbody>
          {f.renglones.length ? (
            f.renglones.map((r, i) => (
              <tr key={i} className="align-top">
                <td className="py-0.5 pr-2">{textoCantidad(r.cantidad, r.unidad)}</td>
                <td className="py-0.5 pr-2 break-words">
                  {r.nombre}
                  {vaSuelto(r.unidad) || r.cantidad > 1 ? (
                    <span className="block text-marino/55">
                      {plataExacta(neto(r.precio, r))}
                      {vaSuelto(r.unidad) ? porUnidad(r.unidad) : " c/u"}
                    </span>
                  ) : null}
                </td>
                {esA ? <td className="py-0.5 pr-2 text-right whitespace-nowrap">{ALICUOTAS[r.iva].t}</td> : null}
                <td className="py-0.5 text-right whitespace-nowrap">{plataExacta(neto(r.importe, r))}</td>
              </tr>
            ))
          ) : (
            <tr className="align-top">
              <td className="py-0.5 pr-2">1</td>
              <td className="py-0.5 pr-2">{f.detalle}</td>
              {esA ? <td className="py-0.5 pr-2 text-right whitespace-nowrap">{unico ? ALICUOTAS[unico].t : "Varios"}</td> : null}
              <td className="py-0.5 text-right whitespace-nowrap">{plataExacta(esA ? Math.round((iva.neto + iva.exento) * 100) / 100 : f.total)}</td>
            </tr>
          )}
          {resto ? (
            <tr>
              <td />
              <td className="py-0.5 pr-2">Redondeo</td>
              {esA ? <td /> : null}
              <td className="py-0.5 text-right whitespace-nowrap">{plataExacta(resto)}</td>
            </tr>
          ) : null}
        </tbody>
      </table>

      <div className="mt-2 border-t border-marino/30 pt-2">
        {esA ? (
          <dl className="mb-1 space-y-0.5 text-xs">
            {iva.neto ? <Linea t="Neto gravado" n={iva.neto} /> : null}
            {iva.exento ? <Linea t="Exento" n={iva.exento} /> : null}
            {f.alicuotas.filter((d) => d.alicuota !== "exento").map((d) => (
              <Linea key={d.alicuota} t={`IVA ${ALICUOTAS[d.alicuota].t}`} n={d.iva} />
            ))}
          </dl>
        ) : null}
        <div className="flex items-baseline justify-between">
          <span className="text-xs">Importe total</span>
          <span className="text-lg font-black">{plataExacta(f.total)}</span>
        </div>
      </div>

      {letra === "B" && f.receptor.condicion === CONDICIONES_RECEPTOR.consumidorFinal.id ? (
        <div className="mt-2 border-t border-marino/30 pt-2 text-xs">
          <p className="font-semibold">Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)</p>
          <dl>
            <Linea t="IVA Contenido" n={iva.iva} />
            <Linea t="Otros Impuestos Nacionales Indirectos" n={0} />
          </dl>
        </div>
      ) : null}
      {esA && f.receptor.condicion === CONDICIONES_RECEPTOR.monotributo.id ? (
        <p className="mt-2 border-t border-marino/30 pt-2 text-[11px]">El crédito fiscal discriminado en el presente comprobante solo podrá ser computado a efectos del Procedimiento permanente de transición al Régimen General.</p>
      ) : null}

      <footer className="mt-4 flex items-center gap-3 border-t border-marino/30 pt-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={f.qr} alt="QR de ARCA para verificar la factura" width={110} height={110} className="shrink-0" />
        <div className="min-w-0 text-xs">
          <p className="font-black">Comprobante autorizado por ARCA</p>
          <p>CAE: {f.cae}</p>
          {f.caeVence ? <p>Vencimiento del CAE: {fecha(f.caeVence)}</p> : null}
          <p className="mt-1 text-[11px] text-marino/60">Hecho con VeciRed.</p>
        </div>
      </footer>
    </article>
  );
}

function Linea({ t, n }: { t: string; n: number }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{t}</dt>
      <dd className="whitespace-nowrap">{plataExacta(n)}</dd>
    </div>
  );
}
