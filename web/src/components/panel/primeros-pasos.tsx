"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";

export type Paso = { texto: string; detalle: string; href: string; hecho: boolean };

const clave = (comercio: number) => `vecired-primeros-pasos-${comercio}`;
const escuchar = (avisar: () => void) => {
  window.addEventListener("storage", avisar);
  return () => window.removeEventListener("storage", avisar);
};

// Guía para un comercio que recién empieza: qué cargar para aprovechar el
// panel. Se va tildando sola y desaparece cuando está todo (o si la ocultan).
export function PrimerosPasos({ comercio, pasos }: { comercio: number; pasos: Paso[] }) {
  const oculto = useSyncExternalStore(
    escuchar,
    () => localStorage.getItem(clave(comercio)) === "1",
    () => false,
  );
  const hechos = pasos.filter((p) => p.hecho).length;
  if (oculto || !pasos.length || hechos === pasos.length) return null;
  const siguiente = pasos.find((p) => !p.hecho);

  function ocultar() {
    localStorage.setItem(clave(comercio), "1");
    window.dispatchEvent(new StorageEvent("storage"));
  }

  return (
    <section className="caja mt-5 border-l-4 border-naranja p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-bold">Primeros pasos</h2>
          <p className="text-xs text-marino/60">Cargá esto y el panel trabaja solo: te avisa qué reponer, qué cobrar y qué hacer cada día.</p>
        </div>
        <button type="button" onClick={ocultar} className="text-xs text-marino/55 underline hover:text-marino">
          Ocultar
        </button>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-marino/10">
          <div className="h-full rounded-full bg-naranja-vivo" style={{ width: `${Math.round((hechos / pasos.length) * 100)}%` }} />
        </div>
        <span className="text-sm font-semibold">
          {hechos} de {pasos.length}
        </span>
      </div>
      <ol className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {pasos.map((p) => (
          <li key={p.texto}>
            <Link
              href={p.href}
              className={`flex items-start gap-2.5 rounded-xl border px-3 py-2 transition ${p.hecho ? "border-transparent bg-[#15803d]/6" : p === siguiente ? "border-naranja bg-naranja/10" : "border-marino/10 hover:bg-marino/5"}`}
            >
              <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-black ${p.hecho ? "bg-[#15803d] text-white" : "border-2 border-marino/30"}`}>{p.hecho ? "✓" : ""}</span>
              <span className="min-w-0">
                <span className={`block text-sm font-semibold ${p.hecho ? "text-marino/55 line-through" : ""}`}>{p.texto}</span>
                {p.hecho ? null : <span className="block text-xs text-marino/60">{p.detalle}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
