import Link from "next/link";
import { plata } from "@/lib/formato";
import type { cuentaDelMes, GastoMes } from "@/lib/panel/ganancia-mes";

// La cuenta, renglón por renglón, con el resultado abajo.
export function Cuenta({
  c,
  mes,
  enCurso,
  perdidas,
  absorbido,
  caja,
  otros,
  verCostos,
  compras,
}: {
  c: ReturnType<typeof cuentaDelMes>;
  mes: string;
  enCurso: boolean;
  perdidas: number;
  absorbido: number;
  caja: GastoMes[];
  otros: GastoMes[];
  verCostos: boolean;
  compras: boolean;
}) {
  const total = (xs: GastoMes[]) => xs.reduce((t, x) => t + x.monto, 0);
  const perdio = c.ganancia < 0;
  return (
    <section className="caja min-w-0 p-4 sm:p-5">
      <h2 className="text-base font-bold first-letter:uppercase">
        {mes}
        {enCurso ? <span className="font-normal text-marino/65"> · hasta hoy</span> : null}
      </h2>
      {!c.seMovio ? (
        <p className="mt-2 text-sm text-marino/65">No hay ventas ni gastos en este mes.</p>
      ) : (
        <>
          {c.hayCuenta ? (
            <div className={`mt-3 rounded-2xl p-4 ${perdio ? "bg-[#b42318]/10 text-[#912018]" : "bg-[#15803d]/10 text-[#166534]"}`}>
              <p className="text-sm font-semibold">{perdio ? "Perdiste" : "Ganaste"}</p>
              <p className="text-3xl font-black">{plata(Math.abs(c.ganancia))}</p>
              {c.margen != null && !perdio ? <p className="text-xs">De cada $ 100 que vendiste, te quedaron $ {c.margen}.</p> : null}
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-[#fef3c7] p-4 text-sm text-[#713f12]">
              {verCostos ? "Para saber cuánto ganaste falta cargar cuánto te cuesta lo que vendés." : "No tenés permiso para ver los costos, y sin eso no se puede calcular la ganancia. Pedíselo al dueño del comercio."}{" "}
              {verCostos && compras ? (
                <Link href="/panel/compras" className="font-semibold underline">
                  Cargar costos en Compras
                </Link>
              ) : null}
            </p>
          )}
          <dl className="mt-4 divide-y divide-marino/10 text-sm">
            <Renglon t="Vendiste" v={c.vendido} fuerte detalle={c.reservas ? `${plata(c.local)} en el local y ${plata(c.reservas)} en reservas de VeciRed` : undefined} />
            {c.hayCuenta ? (
              <>
                {c.sinCosto ? <Renglon t="Ventas sin costo cargado" v={-c.sinCosto} detalle="No se cuentan, porque no sabemos cuánto te dejaron" /> : null}
                <Renglon t="Lo que te costó esa mercadería" v={-c.costo} />
                <Renglon t="Te dejaron las ventas" v={c.dejaron} fuerte />
              </>
            ) : null}
            {otros.length ? <Renglon t="Gastos del mes" v={-total(otros)} detalle={otros.map((g) => g.concepto).join(", ")} /> : null}
            {caja.length ? <Renglon t="Gastos de la caja" v={-total(caja)} detalle={caja.map((g) => g.concepto).join(", ")} /> : null}
            {perdidas ? <Renglon t="Roturas, vencidos y pérdidas" v={-perdidas} detalle="A lo que te costaron" /> : null}
            {absorbido ? <Renglon t="Lo que dejaste de cobrar" v={-absorbido} detalle="Lo que absorbió el comercio, por ejemplo por falta de vuelto" /> : null}
            {c.hayCuenta ? <Renglon t={perdio ? "Perdiste" : "Ganaste"} v={c.ganancia} fuerte /> : null}
          </dl>
          {c.hayCuenta && c.sinCosto > 0 ? (
            <p className="mt-3 rounded-xl bg-[#fef3c7] px-3 py-2 text-xs text-[#713f12]">
              Faltan los costos de productos por {plata(c.sinCosto)} vendidos: la ganancia puede ser distinta.{" "}
              {compras ? (
                <Link href="/panel/compras" className="font-semibold underline">
                  Cargarlos en Compras
                </Link>
              ) : null}
            </p>
          ) : null}
          {otros.length || caja.length ? null : <p className="mt-3 rounded-xl bg-[#fef3c7] px-3 py-2 text-xs text-[#713f12]">Todavía no hay gastos cargados este mes: sumá alquiler, sueldos, luz e impuestos para ver la ganancia real.</p>}
        </>
      )}
      <p className="mt-3 text-xs text-marino/65">
        Es una estimación para vos, no reemplaza la cuenta de tu contador. Lo vendido en cuenta corriente se cuenta el día de la venta, aunque no te lo hayan pagado. {enCurso ? "Usa el último costo que cargaste." : "Usa lo que costaba cada producto ese mes, si cargaste la compra."}
      </p>
    </section>
  );
}

function Renglon({ t, v, detalle, fuerte }: { t: string; v: number; detalle?: string; fuerte?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2">
      <dt className={`min-w-0 ${fuerte ? "font-bold" : ""}`}>
        {t}
        {detalle ? <span className="block text-xs font-normal break-words text-marino/65">{detalle}</span> : null}
      </dt>
      <dd className={`shrink-0 whitespace-nowrap ${fuerte ? "font-black" : "font-semibold"}`}>
        {v < 0 ? "−" : ""}
        {plata(Math.abs(v))}
      </dd>
    </div>
  );
}
