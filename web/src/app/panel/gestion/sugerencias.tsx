"use client";

import { useState } from "react";
import { rubrosDe } from "@/lib/panel/modulos";
import { GRUPOS_RUBRO, RUBROS_GESTION, type GrupoRubro, type RubroGestion } from "@/lib/panel/rubros-gestion";
import { sinAcentos } from "@/lib/rubros";

const CHIP = "rounded-xl border px-3 py-2 text-sm font-semibold transition";
const PRENDIDO = "border-[#c2410c] bg-[#c2410c] text-white";
const APAGADO = "border-marino/15 bg-white hover:border-naranja hover:bg-naranja/10";

// "¿Qué rubro sos?": al tocar uno, el panel queda armado para ese rubro.
export function Sugerencias({ inicial, elegido, alElegir, children }: { inicial: GrupoRubro; elegido: string | null; alElegir: (r: RubroGestion) => void; children: React.ReactNode }) {
  const [grupo, setGrupo] = useState<GrupoRubro>(inicial);
  const [busca, setBusca] = useState("");
  const t = sinAcentos(busca.trim());
  const porNombre = RUBROS_GESTION.filter((r) => sinAcentos(r.nombre).includes(t));
  const lista = t.length < 2 ? RUBROS_GESTION.filter((r) => r.grupo === grupo) : porNombre.length ? porNombre : rubrosDe(t);
  return (
    <section aria-labelledby="sugerencias" className="caja mb-5 p-4 sm:p-5">
      <h2 id="sugerencias" className="text-lg font-black">
        Sugerencias
      </h2>
      <p className="mt-0.5 text-sm text-marino/70">¿Qué rubro sos? Tocá el tuyo y te armamos el panel con lo que más le sirve.</p>
      <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscá tu rubro…" aria-label="Buscar rubro" className="campo mt-3 py-2 sm:max-w-sm" />
      {t.length < 2 ? (
        <div role="group" aria-label="Tipo de comercio" className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5 border-b border-marino/10 pb-2 text-sm">
          {GRUPOS_RUBRO.map((g) => (
            <button key={g} type="button" aria-pressed={g === grupo} onClick={() => setGrupo(g)} className={`border-b-2 py-0.5 text-left ${g === grupo ? "border-[#c2410c] font-bold text-[#c2410c]" : "border-transparent text-marino/70 hover:text-marino"}`}>
              {g}
            </button>
          ))}
        </div>
      ) : null}
      {lista.length ? (
        <div role="group" aria-label="Rubros" className="mt-3 flex flex-wrap gap-2">
          {lista.map((r) => (
            <button key={r.id} type="button" aria-pressed={r.id === elegido} onClick={() => alElegir(r)} className={`${CHIP} ${r.id === elegido ? PRENDIDO : APAGADO}`}>
              <span aria-hidden>{r.icono}</span> {r.nombre}
            </button>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm">No encontramos ese rubro. Elegí el más parecido, o armalo a mano con las funciones de abajo.</p>
      )}
      {children}
    </section>
  );
}
