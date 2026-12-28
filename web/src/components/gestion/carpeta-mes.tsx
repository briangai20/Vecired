import Link from "next/link";
import { Flecha } from "@/components/panel/elegir-dia";
import { Dato } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import type { CarpetaMes } from "@/lib/panel/contador";
import { correrMes, nombreMes } from "@/lib/panel/ganancia-mes";
import { nombreMedio } from "@/lib/panel/gestion";

const cuantas = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

// Un mes de la carpeta: lo ven igual el comercio (en su panel) y el contador (con su enlace).
export function CarpetaDelMes({ c, mes, actual, alta, ruta, planilla }: { c: CarpetaMes; mes: string; actual: string; alta: string; ruta: string; planilla: string }) {
  const boton = "flex h-11 items-center gap-1 rounded-xl border border-marino/20 bg-white text-sm font-semibold hover:bg-marino/5";
  return (
    <section>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-black first-letter:uppercase">
          {nombreMes(mes)}
          {mes === actual ? <span className="text-sm font-normal text-marino/65"> · en curso</span> : null}
        </h2>
        <div className="flex items-center gap-1">
          {mes > alta ? (
            <Link href={`${ruta}?mes=${correrMes(mes, -1)}`} scroll={false} className={`${boton} pr-3.5 pl-2`} aria-label="Mes anterior">
              <Flecha hacia="atras" /> Anterior
            </Link>
          ) : null}
          {mes < actual ? (
            <Link href={`${ruta}?mes=${correrMes(mes, 1)}`} scroll={false} className={`${boton} pr-2 pl-3.5`} aria-label="Mes siguiente">
              Siguiente <Flecha hacia="adelante" />
            </Link>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Dato titulo="Vendido en el local" valor={plata(c.ventas.total)} detalle={`${cuantas(c.ventas.cantidad, "venta", "ventas")}, sin las anuladas ni lo devuelto`} />
        <Dato titulo="Reservas de VeciRed retiradas" valor={plata(c.reservas.total)} detalle={cuantas(c.reservas.cantidad, "retirada", "retiradas")} />
        <Dato titulo="Facturado en ARCA desde VeciRed" valor={plata(c.facturas.total)} detalle={c.facturas.cantidad ? `${cuantas(c.facturas.cantidad, "comprobante", "comprobantes")}${c.facturas.iva ? ` · IVA ${plata(c.facturas.iva)}` : ""}` : "Sin facturas emitidas desde VeciRed"} />
        <Dato
          titulo="Compras a proveedores"
          valor={plata(c.compras.total)}
          detalle={c.compras.cantidad ? `${cuantas(c.compras.cantidad, "compra", "compras")}${c.compras.iva ? ` · IVA ${plata(c.compras.iva)}` : ""}${c.compras.sinFactura ? ` · ${c.compras.sinFactura} sin factura cargada` : ""}` : "Sin compras cargadas"}
        />
        <Dato titulo="Gastos" valor={plata(c.gastos.total)} detalle={c.gastos.cantidad ? cuantas(c.gastos.cantidad, "gasto", "gastos") : "Sin gastos cargados"} />
        <div className="caja p-4">
          <p className="text-xs font-medium text-marino/65">Cómo pagaron en el local</p>
          {c.ventas.porMedio.length ? (
            <ul className="mt-1 text-sm">
              {c.ventas.porMedio.map((m) => (
                <li key={m.medio} className="flex justify-between gap-3">
                  <span>{nombreMedio(m.medio)}</span>
                  <b className="shrink-0">{plata(m.total)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-marino/65">Sin ventas.</p>
          )}
        </div>
      </div>
      <a href={`${planilla}?mes=${mes}`} download className="boton mt-4 block rounded-xl px-5 py-3 text-center font-semibold sm:inline-block">
        Bajar todo en Excel
      </a>
      <p className="mt-2 text-xs text-marino/65">Trae una hoja para cada cosa: ventas con su detalle, devoluciones, reservas, facturas de proveedores con IVA, facturas emitidas, gastos, pagos a proveedores y caja. No es un comprobante fiscal.</p>
    </section>
  );
}
