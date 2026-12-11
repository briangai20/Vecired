"use client";

import { useState, useTransition } from "react";
import { cambiarResumenMail } from "./acciones";

// Casilla para recibir el resumen por mail todos los lunes. Se guarda recién
// cuando el comerciante toca "Guardar".
export function RecibirPorMail({ inicial, mail }: { inicial: boolean; mail: string | null }) {
  const [guardado, setGuardado] = useState(inicial);
  const [si, setSi] = useState(inicial);
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();
  function guardar() {
    setAviso(null);
    empezar(async () => {
      const r = await cambiarResumenMail(si);
      if (r.error) setAviso({ error: r.error });
      else {
        setGuardado(si);
        setAviso({ ok: "Guardado." });
      }
    });
  }
  return (
    <div className="text-sm">
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={si} disabled={guardando} onChange={(e) => (setSi(e.target.checked), setAviso(null))} className="mt-0.5 h-4 w-4" />
        <span>
          Mandarme este resumen por mail todos los lunes a la mañana
          {mail ? <span className="block text-xs text-marino/60">A {mail}. También te llega un aviso a la campanita.</span> : null}
        </span>
      </label>
      {si !== guardado ? (
        <div className="mt-2 flex items-center gap-2 pl-6">
          <button type="button" onClick={guardar} disabled={guardando} className="boton rounded-lg px-3 py-1.5 text-xs font-semibold">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <button type="button" onClick={() => setSi(guardado)} disabled={guardando} className="text-xs underline">
            Cancelar
          </button>
        </div>
      ) : null}
      {aviso?.ok ? <p className="mt-1 pl-6 text-xs font-semibold text-[#15803d]">{aviso.ok}</p> : null}
      {aviso?.error ? <p className="mt-1 text-xs text-[#b42318]">{aviso.error}</p> : null}
    </div>
  );
}
