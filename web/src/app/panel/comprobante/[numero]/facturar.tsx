"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { facturarReservas, facturarVenta, notaDeCredito, reintentarFactura, type Receptor } from "@/app/panel/facturas/acciones";
import { CONDICIONES_RECEPTOR, esFactura, esNotaCredito, letraPara, NOMBRE_TIPO, type CondicionEmisor, type CondicionReceptor, type TipoDoc } from "@/lib/arca/tipos";
import { plataExacta as plata } from "@/lib/formato";

export type FacturaVenta = { id: number; tipo: number; numero: string | null; estado: "pendiente" | "emitida" | "rechazada"; total: number; error: string | null; devolucion_id: number | null };

// La factura de ARCA de una venta (o de unas reservas retiradas): hacerla (con o sin datos del cliente),
// verla, reintentarla si quedó a medias y las notas de crédito por
// devoluciones o por la anulación de la venta.
export function FacturaDeVenta({
  de,
  emisor,
  lista,
  facturas,
  devolucionesSinNota,
  anulada,
  quedaPorFacturar,
  cliente,
  abierto,
}: {
  de: { venta: number } | { reservas: number[] };
  emisor: CondicionEmisor; // de su condición y la del cliente sale la letra
  lista: boolean; // datos cargados y conexión probada
  facturas: FacturaVenta[];
  devolucionesSinNota: { id: number; total: number }[];
  anulada: boolean;
  quedaPorFacturar: number;
  cliente: string | null;
  abierto: boolean;
}) {
  const [mensaje, setMensaje] = useState<{ ok?: string; error?: string }>({});
  const [ocupado, empezar] = useTransition();
  const [form, setForm] = useState(abierto);
  const [r, setR] = useState<Receptor>({ doc: "sinIdentificar", numero: "", condicion: "consumidorFinal", nombre: cliente ?? "", domicilio: "" });
  const letra = letraPara(emisor, r.condicion);
  const esReserva = "reservas" in de;

  const factura = facturas.find((f) => esFactura(f.tipo) && f.estado !== "rechazada");
  const rechazada = !factura ? facturas.find((f) => esFactura(f.tipo) && f.estado === "rechazada") : undefined;
  const notas = facturas.filter((f) => esNotaCredito(f.tipo));
  const anulacion = notas.find((n) => n.devolucion_id === null && n.estado !== "rechazada");
  const correr = (fn: () => Promise<{ error?: string }>, ok: string) =>
    empezar(async () => {
      setMensaje({});
      const x = await fn();
      setMensaje(x.error ? { error: x.error } : { ok });
    });

  if (!lista) {
    return (
      <section className="caja p-4 text-sm">
        <h2 className="font-black">Factura electrónica</h2>
        <p className="mt-1 text-marino/70">
          Para hacer facturas de ARCA desde VeciRed, primero configurala en{" "}
          <Link href="/panel/facturas" className="underline">
            Facturas de ARCA
          </Link>
          .
        </p>
      </section>
    );
  }

  return (
    <section className="caja p-4 text-sm">
      <h2 className="font-black">Factura electrónica</h2>

      {factura ? (
        <div className="mt-2 space-y-2">
          <Fila f={factura} nombre={NOMBRE_TIPO[factura.tipo]} onReintentar={() => correr(() => reintentarFactura(factura.id), "Factura emitida.")} ocupado={ocupado} />
          {notas.map((n) => (
            <Fila key={n.id} f={n} nombre={`${NOMBRE_TIPO[n.tipo]} (${n.devolucion_id ? "devolución" : "anulación"})`} onReintentar={() => correr(() => reintentarFactura(n.id), "Nota de crédito emitida.")} ocupado={ocupado} />
          ))}
          {factura.estado === "emitida"
            ? devolucionesSinNota.map((d) => (
                <button key={d.id} type="button" disabled={ocupado} onClick={() => correr(() => notaDeCredito(factura.id, d.id), "Nota de crédito emitida.")} className="block rounded-xl border border-marino/20 bg-white px-3 py-2 text-left font-semibold hover:bg-marino/5 disabled:opacity-70">
                  Hacer nota de crédito por la devolución de {plata(d.total)}
                </button>
              ))
            : null}
          {factura.estado === "emitida" && anulada && !anulacion ? (
            <button type="button" disabled={ocupado} onClick={() => correr(() => notaDeCredito(factura.id, null), "Factura anulada con nota de crédito.")} className="block rounded-xl border border-[#b42318]/40 bg-white px-3 py-2 text-left font-semibold text-[#b42318] hover:bg-[#b42318]/5 disabled:opacity-70">
              La venta está anulada: hacer la nota de crédito que anula la factura
            </button>
          ) : null}
          {factura.estado === "emitida" && esReserva && !anulacion ? (
            <details>
              <summary className="cursor-pointer text-xs text-marino/70">¿Te devolvieron la compra o la factura está mal?</summary>
              <button type="button" disabled={ocupado} onClick={() => correr(() => notaDeCredito(factura.id, null), "Factura anulada con nota de crédito.")} className="mt-2 block rounded-xl border border-[#b42318]/40 bg-white px-3 py-2 text-left font-semibold text-[#b42318] hover:bg-[#b42318]/5 disabled:opacity-70">
                Anular la factura con una nota de crédito por {plata(factura.total)}
              </button>
            </details>
          ) : null}
        </div>
      ) : anulada ? (
        <p className="mt-1 text-marino/70">La venta está anulada: no se puede facturar.</p>
      ) : quedaPorFacturar <= 0 ? (
        <p className="mt-1 text-marino/70">No hay nada para facturar acá.</p>
      ) : !form ? (
        <div className="mt-2">
          {rechazada?.error ? <p className="mb-2 text-xs break-words text-[#b42318]">La vez anterior ARCA la rechazó: {rechazada.error}</p> : null}
          <button type="button" onClick={() => setForm(true)} className="boton rounded-xl px-4 py-2 font-semibold">
            Hacer factura por {plata(quedaPorFacturar)}
          </button>
        </div>
      ) : (
        <form
          className="mt-2 grid gap-2 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            correr(() => ("venta" in de ? facturarVenta(de.venta, r) : facturarReservas(de.reservas, r)), "Factura emitida.");
          }}
        >
          <label className="text-xs font-semibold">
            Cliente
            <select value={r.doc} onChange={(e) => setR({ ...r, doc: e.target.value as TipoDoc, condicion: e.target.value === "cuit" ? r.condicion : "consumidorFinal" })} className="campo mt-1 py-1.5">
              <option value="sinIdentificar">Consumidor final (sin datos)</option>
              <option value="dni">Con DNI</option>
              <option value="cuit">Con CUIT</option>
              <option value="cuil">Con CUIL</option>
            </select>
          </label>
          {r.doc !== "sinIdentificar" ? (
            <label className="text-xs font-semibold">
              Número
              <input value={r.numero} onChange={(e) => setR({ ...r, numero: e.target.value })} inputMode="numeric" required className="campo mt-1 py-1.5" />
            </label>
          ) : null}
          {r.doc === "cuit" ? (
            <label className="text-xs font-semibold">
              Condición frente al IVA
              <select value={r.condicion} onChange={(e) => setR({ ...r, condicion: e.target.value as CondicionReceptor })} className="campo mt-1 py-1.5">
                {Object.entries(CONDICIONES_RECEPTOR).map(([k, c]) => (
                  <option key={k} value={k}>
                    {c.t}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="text-xs font-semibold">
            {letra === "A" ? "Nombre o razón social" : <>Nombre <span className="font-normal text-marino/60">(opcional)</span></>}
            <input value={r.nombre} onChange={(e) => setR({ ...r, nombre: e.target.value })} maxLength={120} required={letra === "A"} className="campo mt-1 py-1.5" />
          </label>
          {letra === "A" ? (
            <label className="text-xs font-semibold">
              Domicilio
              <input value={r.domicilio} onChange={(e) => setR({ ...r, domicilio: e.target.value })} maxLength={160} required className="campo mt-1 py-1.5" />
            </label>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button disabled={ocupado} className="boton rounded-xl px-4 py-2 font-semibold disabled:opacity-70">
              {ocupado ? "Pidiendo el CAE a ARCA…" : `Emitir Factura ${letra} por ${plata(quedaPorFacturar)}`}
            </button>
            <button type="button" onClick={() => setForm(false)} className="rounded-xl px-3 py-2 text-marino/70 hover:bg-marino/5">
              Cancelar
            </button>
          </div>
        </form>
      )}

      <p role="status" aria-live="polite" className="mt-2 text-sm">
        {mensaje.error ? <span className="font-semibold break-words text-[#b42318]">✖ {mensaje.error}</span> : mensaje.ok ? <span className="font-semibold text-[#15803d]">✔ {mensaje.ok}</span> : null}
      </p>
    </section>
  );
}

function Fila({ f, nombre, onReintentar, ocupado }: { f: FacturaVenta; nombre: string; onReintentar: () => void; ocupado: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span>
        <b>{nombre}</b> {f.numero ?? ""} · {plata(f.total)}
      </span>
      {f.estado === "emitida" ? (
        <>
          <span className="text-xs font-semibold text-[#15803d]">✔ Emitida</span>
          <Link href={`/panel/factura/${f.id}`} className="font-semibold underline">
            Ver e imprimir
          </Link>
        </>
      ) : f.estado === "pendiente" ? (
        <>
          <span className="text-xs font-semibold text-[#b45309]">Pendiente</span>
          <button type="button" disabled={ocupado} onClick={onReintentar} className="rounded-lg border border-marino/20 bg-white px-2.5 py-1 text-xs font-semibold hover:bg-marino/5 disabled:opacity-70">
            {ocupado ? "Reintentando…" : "Reintentar"}
          </button>
          {f.error ? <span className="block w-full text-xs break-words text-[#b42318]">{f.error}</span> : null}
        </>
      ) : (
        <span className="text-xs font-semibold break-words text-[#b42318]">Rechazada{f.error ? `: ${f.error}` : ""}</span>
      )}
    </div>
  );
}
