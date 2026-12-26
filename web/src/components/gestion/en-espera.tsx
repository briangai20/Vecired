"use client";

import { plataExacta } from "@/lib/formato";
import type { VentaEspera } from "@/lib/panel/ventas-espera";

// Las ventas en espera de este equipo, arriba de la venta actual.
export function EnEspera({ ventas, alRetomar, alBorrar, bloqueada }: { ventas: VentaEspera[]; alRetomar: (v: VentaEspera) => void; alBorrar: (v: VentaEspera) => void; bloqueada: boolean }) {
  if (!ventas.length) return null;
  return (
    <section aria-label="Ventas en espera" className="rounded-2xl border border-[#b45309]/40 bg-[#b45309]/8 px-3 py-2">
      <p className="text-sm font-semibold">⏸ {ventas.length === 1 ? "1 venta en espera" : `${ventas.length} ventas en espera`}</p>
      <ul className="mt-1 divide-y divide-[#b45309]/20">
        {ventas.map((v) => {
          const nombres = v.lineas.map((l) => l.nombre);
          return (
            <li key={v.id} className="flex items-center gap-2 py-2 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {plataExacta(v.total)}
                  <span className="font-normal text-(--t-suave)">
                    {" "}
                    · {new Date(v.desde).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" })}
                    {v.clienteNombre ? ` · ${v.clienteNombre}` : ""}
                  </span>
                </p>
                <p className="line-clamp-2 text-xs break-words text-(--t-suave)">{nombres.slice(0, 3).join(", ") + (nombres.length > 3 ? ` y ${nombres.length - 3} más` : "")}</p>
              </div>
              <button type="button" disabled={bloqueada} onClick={() => alRetomar(v)} className="boton shrink-0 rounded-xl px-3 py-2 text-xs font-bold disabled:opacity-60">
                Retomar
              </button>
              <button
                type="button"
                aria-label={`Borrar la venta en espera de ${plataExacta(v.total)}`}
                onClick={() => {
                  if (window.confirm(`¿Borrar la venta en espera de ${plataExacta(v.total)}?`)) alBorrar(v);
                }}
                className="grid h-9 w-8 shrink-0 place-items-center rounded-lg text-(--t-suave) hover:bg-(--t-capa-2)"
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {bloqueada ? <p className="pb-1 text-xs text-(--t-suave)">Para retomar una, primero terminá o cancelá lo que estás haciendo.</p> : null}
    </section>
  );
}
