"use client";

import Link from "next/link";
import { useState } from "react";
import { ConVoz } from "@/components/con-voz";
import { buscarAyuda, TEMAS, type ArticuloVisible } from "@/lib/panel/ayuda";

export function BuscarAyuda({ articulos, inicial, esDueno }: { articulos: ArticuloVisible[]; inicial: string; esDueno: boolean }) {
  const [q, setQ] = useState(inicial);
  const buscando = !!q.trim();
  const { lista, aprox } = buscarAyuda(articulos, q);
  return (
    <>
      <ConVoz className="block max-w-xl">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej.: anular una venta" aria-label="Buscar en la ayuda" autoComplete="off" maxLength={80} className="campo w-full pr-11" />
      </ConVoz>
      {buscando ? (
        <section className="caja mt-4 px-4 py-2 sm:px-5" aria-live="polite">
          {lista.length ? (
            <>
              {aprox ? <p className="pt-2 text-sm text-marino/70">No encontramos eso exacto. Quizás te sirva:</p> : null}
              <Lista articulos={lista} esDueno={esDueno} />
            </>
          ) : (
            <p className="py-3 text-sm">No hay ninguna respuesta con “{q.trim()}”. Probá con otra palabra o escribinos.</p>
          )}
        </section>
      ) : (
        // Dos columnas en la compu, cada una con sus temas: sin huecos y sin que se muevan al abrir una pregunta.
        <div className="mt-4 grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-2">
          {[TEMAS.slice(0, 3), TEMAS.slice(3)].map((temas) => (
            <div key={temas[0]} className="grid min-w-0 gap-4">
              {temas.map((t) => {
                const suyos = articulos.filter((a) => a.tema === t);
                return suyos.length ? (
                  <section key={t} className="caja min-w-0 px-4 pt-4 pb-2 sm:px-5">
                    <h2 className="text-base font-bold">{t}</h2>
                    <Lista articulos={suyos} esDueno={esDueno} />
                  </section>
                ) : null;
              })}
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function Lista({ articulos, esDueno }: { articulos: ArticuloVisible[]; esDueno: boolean }) {
  return (
    <div className="divide-y divide-marino/10">
      {articulos.map((a) => (
        <details key={a.id} className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-2.5 text-sm font-semibold hover:text-[#c2410c] [&::-webkit-details-marker]:hidden">
            {a.p}
            <span aria-hidden className="shrink-0 text-xl leading-none text-marino/50 transition group-open:rotate-45">
              +
            </span>
          </summary>
          <div className="pb-4 text-sm">
            <ol className="list-decimal space-y-1 pl-5 marker:font-semibold marker:text-marino/50">
              {a.pasos.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
            {a.nota ? <p className="mt-2 text-marino/70">{a.nota}</p> : null}
            {a.estado === "ok" ? (
              <Link href={a.href} className="mt-3 inline-block rounded-xl border border-marino/20 px-3 py-2 font-semibold hover:bg-marino/5">
                {a.abre === "esa pantalla" ? "Abrir esa pantalla" : `Ir a ${a.abre}`}
              </Link>
            ) : a.estado === "apagada" ? (
              <p className="mt-3 rounded-xl bg-naranja/10 px-3 py-2">
                Esta función está apagada en tu comercio.{" "}
                {esDueno ? (
                  <Link href="/panel/gestion" className="font-semibold underline">
                    Prendela en Mi gestión
                  </Link>
                ) : (
                  "La prende el dueño, en Mi gestión."
                )}
              </p>
            ) : (
              <p className="mt-3 rounded-xl bg-naranja/10 px-3 py-2">Esta función no está incluida en el plan de tu comercio.</p>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}
