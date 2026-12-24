"use client";

import { useState, useTransition } from "react";
import { cancelarPresupuesto } from "../acciones";

export function Cancelar({ id, cancelado }: { id: number; cancelado: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  return (
    <>
      <button
        type="button"
        disabled={haciendo}
        onClick={() => {
          setError(null);
          empezar(async () => {
            const r = await cancelarPresupuesto(id, !cancelado).catch(() => ({ error: "Sin conexión. Probá de nuevo." }));
            if (r.error) setError(r.error);
          });
        }}
        className="px-2 py-2 text-sm underline disabled:opacity-60"
      >
        {haciendo ? "Un momento…" : cancelado ? "Volver a ponerlo vigente" : "No se hizo: cancelarlo"}
      </button>
      {error ? (
        <p role="alert" className="w-full text-sm text-[#c92a2a]">
          {error}
        </p>
      ) : null}
    </>
  );
}
