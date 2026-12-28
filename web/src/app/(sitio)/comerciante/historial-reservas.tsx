"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { BotonVoz } from "@/components/boton-voz";
import { ListaConMas } from "@/components/lista-con-mas";
import { plata } from "@/lib/formato";
import { buscarReservas, MAX_HISTORIAL, type ReservaVieja } from "@/lib/panel/historial-reservas";
import { historialReservas } from "./acciones";

const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "numeric", year: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });

// Las reservas terminadas. Se traen recién al abrirlo, para no demorar las que
// hay que responder, y se vuelven a traer cada vez que se abre.
export function HistorialReservas({ comercio, cuantas, etiquetas, conFactura = false }: { comercio: number; cuantas: number; etiquetas: Record<string, string>; conFactura?: boolean }) {
  const [lista, setLista] = useState<ReservaVieja[] | null>(null);
  const [error, setError] = useState(false);
  const [q, setQ] = useState("");
  const [cargando, empezar] = useTransition();
  const traer = () =>
    empezar(async () => {
      setError(false);
      try {
        const r = await historialReservas(comercio);
        if (r) setLista(r);
        else setError(true);
      } catch {
        setError(true);
      }
    });
  const { lista: visibles, aprox } = buscarReservas(lista ?? [], q);
  return (
    <details className="mt-4 text-sm" onToggle={(e) => e.currentTarget.open && traer()}>
      <summary className="cursor-pointer text-(--t-suave)">Historial ({cuantas})</summary>
      {error ? (
        <p role="alert" className="mt-3 text-(--t-mal)">
          No pudimos traer el historial.{" "}
          <button type="button" onClick={traer} className="underline">
            Probar de nuevo
          </button>
        </p>
      ) : !lista ? (
        <p role="status" className="mt-3 text-(--t-suave)">
          {cargando ? "Buscando las reservas…" : ""}
        </p>
      ) : (
        <>
          <div className="relative mt-3">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" aria-label="Buscar en el historial de reservas" placeholder="Buscar por cliente o producto…" className="campo pr-12" />
            <BotonVoz alEscuchar={setQ} alTerminar={setQ} className="absolute top-1/2 right-1.5 -translate-y-1/2" />
          </div>
          {q.trim() ? (
            <p role="status" className="mt-2 text-xs text-(--t-suave)">
              {!visibles.length ? `No hay reservas terminadas con “${q.trim()}”.` : aprox ? `No encontramos “${q.trim()}” tal cual: te mostramos lo más parecido.` : `${visibles.length} ${visibles.length === 1 ? "reserva" : "reservas"}`}
            </p>
          ) : null}
          <ListaConMas key={q} deA={20} className="mt-2 divide-y divide-(--t-borde)">
            {visibles.map((r) => (
              <div key={r.id} className="flex justify-between gap-3 py-2">
                <div className="min-w-0">
                  <p className="break-words">
                    {r.producto} × {r.cantidad} · {r.cliente}
                  </p>
                  {r.nota ? <p className="text-xs break-words text-(--t-suave)">📝 {r.nota}</p> : null}
                  <p className="text-xs text-(--t-suave)">
                    {fecha(r.creada)} · {etiquetas[r.estado] ?? r.estado}
                    {conFactura && r.estado === "retirada" && r.total ? (
                      <>
                        {" · "}
                        <Link href={`/panel/factura/reserva/${r.id}`} prefetch={false} className="font-semibold underline">
                          Factura
                        </Link>
                      </>
                    ) : null}
                  </p>
                </div>
                <b className="shrink-0">{plata(r.total)}</b>
              </div>
            ))}
          </ListaConMas>
          {cuantas > MAX_HISTORIAL ? <p className="mt-2 text-xs text-(--t-suave)">Se busca entre las últimas {MAX_HISTORIAL} reservas.</p> : null}
        </>
      )}
    </details>
  );
}
