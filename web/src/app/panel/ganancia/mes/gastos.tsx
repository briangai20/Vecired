"use client";

import { useState, useTransition } from "react";
import { plataExacta } from "@/lib/formato";
import { montoTexto } from "@/lib/panel/factura";
import { borrarGastoMes, cambiarGastoMes, copiarGastosMes, marcarMercaderia, sumarGastoMes, type Resultado } from "../../gestion-acciones";

const COMUNES = ["Alquiler", "Sueldos", "Luz", "Internet y teléfono", "Impuestos", "Comisiones de tarjetas"];

function useAccion() {
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const hacer = (accion: () => Promise<Resultado>, alTerminar?: () => void) => {
    setError(null);
    empezar(async () => {
      try {
        const r = await accion();
        if (r.error) setError(r.error);
        else alTerminar?.();
      } catch {
        setError("No se pudo guardar. Revisá la conexión.");
      }
    });
  };
  const aviso = error ? (
    <p role="alert" className="mt-2 text-xs text-[#a61e1e]">
      {error}
    </p>
  ) : null;
  return { aviso, haciendo, hacer };
}

const enPesos = (n: number) => n.toFixed(2).replace(/\.00$/, "").replace(".", ",");

type Gasto = { id: number; concepto: string; monto: number };

export function OtrosGastos({ mes, gastos, copiar }: { mes: string; gastos: Gasto[]; copiar: string[] }) {
  const { aviso, haciendo, hacer } = useAccion();
  const [concepto, setConcepto] = useState("");
  const [monto, setMonto] = useState("");
  const [cambiando, setCambiando] = useState<{ id: number; monto: string } | null>(null);
  const puestos = new Set(gastos.map((g) => g.concepto.toLowerCase()));
  const sugeridos = COMUNES.filter((c) => !puestos.has(c.toLowerCase()));
  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-base font-bold">Gastos del mes</h2>
      <p className="text-xs text-marino/65">Los que no pagaste con la caja: alquiler, sueldos, luz, impuestos. Lo que ya anotaste como gasto en la caja no lo repitas acá.</p>
      {gastos.length ? (
        <ul className="mt-2 divide-y divide-marino/10 text-sm">
          {gastos.map((g) => (
            <li key={g.id} className="py-2">
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0 break-words">{g.concepto}</span>
                <b className="shrink-0">{plataExacta(g.monto)}</b>
              </div>
              {cambiando?.id === g.id ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    hacer(() => cambiarGastoMes(g.id, Number(montoTexto(cambiando.monto) || 0)), () => setCambiando(null));
                  }}
                  className="mt-1 flex items-center gap-2 text-xs"
                >
                  <input autoFocus value={cambiando.monto} onChange={(e) => setCambiando({ id: g.id, monto: e.target.value })} inputMode="decimal" aria-label={`Monto de ${g.concepto}`} className="campo min-w-0 flex-1 py-1.5" />
                  <button disabled={haciendo} className="boton rounded-lg px-3 py-2 font-semibold">
                    Guardar
                  </button>
                  <button type="button" onClick={() => setCambiando(null)} className="px-1 py-2 underline">
                    Cancelar
                  </button>
                </form>
              ) : (
                <div className="flex gap-4 text-xs">
                  <button type="button" onClick={() => setCambiando({ id: g.id, monto: enPesos(g.monto) })} className="py-1 font-semibold text-[#c2410c] underline">
                    Cambiar monto
                  </button>
                  <button type="button" disabled={haciendo} onClick={() => confirm(`¿Borrar ${g.concepto} de ${plataExacta(g.monto)}?`) && hacer(() => borrarGastoMes(g.id))} className="py-1 text-[#a61e1e] underline">
                    Borrar
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {copiar.length ? (
        <button type="button" disabled={haciendo} onClick={() => hacer(() => copiarGastosMes(mes))} className="mt-3 w-full rounded-xl border border-marino/20 px-3 py-2.5 text-left text-sm font-semibold hover:bg-marino/5">
          Copiar los del mes anterior
          <span className="block text-xs font-normal break-words text-marino/65">{copiar.join(", ")}. Después podés cambiar los montos.</span>
        </button>
      ) : null}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          hacer(
            () => sumarGastoMes({ mes, concepto, monto: Number(montoTexto(monto) || 0) }),
            () => {
              setConcepto("");
              setMonto("");
            },
          );
        }}
        className="mt-3 space-y-2 text-xs"
      >
        {sugeridos.length ? (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Gastos comunes">
            {sugeridos.map((s) => (
              <button key={s} type="button" aria-pressed={concepto === s} onClick={() => setConcepto(s)} className={`rounded-full border px-3 py-1.5 ${concepto === s ? "border-marino bg-marino text-white" : "border-marino/20 hover:bg-marino/5"}`}>
                {s}
              </button>
            ))}
          </div>
        ) : null}
        <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
          <label>
            Qué fue
            <input value={concepto} onChange={(e) => setConcepto(e.target.value)} required maxLength={60} className="campo mt-1 py-1.5" />
          </label>
          <label>
            Cuánto
            <input value={monto} onChange={(e) => setMonto(e.target.value)} required inputMode="decimal" placeholder="$ 0" className="campo mt-1 py-1.5" />
          </label>
        </div>
        <button disabled={haciendo} className="boton rounded-lg px-4 py-2 font-semibold">
          {haciendo ? "Guardando…" : "Sumar gasto"}
        </button>
      </form>
      {aviso}
    </section>
  );
}

type Junto = { concepto: string; monto: number; ids: number[] };

export function GastosCaja({ gastos, mercaderia }: { gastos: Junto[]; mercaderia: Junto[] }) {
  const { aviso, haciendo, hacer } = useAccion();
  const lista = (xs: Junto[], es: boolean) => (
    <ul className="mt-1 divide-y divide-marino/10 text-sm">
      {xs.map((g) => (
        <li key={g.ids[0]} className="py-2">
          <div className="flex items-start justify-between gap-3">
            <span className="min-w-0 break-words">{g.concepto}</span>
            <b className="shrink-0">{plataExacta(g.monto)}</b>
          </div>
          <button type="button" disabled={haciendo} onClick={() => hacer(() => marcarMercaderia(g.ids, !es))} className="py-1 text-xs font-semibold text-[#c2410c] underline">
            {es ? "Restarlo como gasto" : "Fue para comprar mercadería"}
          </button>
        </li>
      ))}
    </ul>
  );
  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-base font-bold">Gastos de la caja</h2>
      <p className="text-xs text-marino/65">Los que anotaste en Ventas y caja. Los retiros no se restan: es plata tuya que sacaste.</p>
      {gastos.length ? lista(gastos, false) : <p className="mt-2 text-sm text-marino/65">No hay gastos para restar.</p>}
      {mercaderia.length ? (
        <>
          <h3 className="mt-3 text-sm font-bold">No se restan: fueron para mercadería</h3>
          <p className="text-xs text-marino/65">Esa plata ya se cuenta en lo que te costó lo que vendiste.</p>
          {lista(mercaderia, true)}
        </>
      ) : null}
      {aviso}
    </section>
  );
}
