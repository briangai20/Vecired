"use client";

import { useState, useTransition } from "react";
import { cambiarResumenMail } from "./acciones";

// Casilla para recibir el resumen por mail todos los lunes.
export function RecibirPorMail({ inicial, mail }: { inicial: boolean; mail: string | null }) {
  const [si, setSi] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  return (
    <div className="text-sm">
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={si}
          disabled={guardando}
          onChange={(e) => {
            const v = e.target.checked;
            setSi(v);
            setError(null);
            empezar(async () => {
              const r = await cambiarResumenMail(v);
              if (r.error) {
                setSi(!v);
                setError(r.error);
              }
            });
          }}
          className="mt-0.5 h-4 w-4"
        />
        <span>
          Mandarme este resumen por mail todos los lunes a la mañana
          {mail ? <span className="block text-xs text-marino/60">A {mail}. También te llega un aviso a la campanita.</span> : null}
        </span>
      </label>
      {error ? <p className="mt-1 text-xs text-[#b42318]">{error}</p> : null}
    </div>
  );
}
