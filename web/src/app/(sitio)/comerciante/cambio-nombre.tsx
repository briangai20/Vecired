"use client";

import { useState, useTransition } from "react";
import type { Tabla } from "@/lib/supabase/tipos";
import { cancelarCambioNombre } from "./acciones";

// Debajo del nombre: cómo va el cambio que se pidió, o que se revisa.
export function EstadoCambioNombre({ comercio, cambio }: { comercio: number; cambio: Tabla<"cambios_nombre"> | null }) {
  const [error, setError] = useState<string>();
  const [cancelando, empezar] = useTransition();
  if (cambio?.estado === "pendiente")
    return (
      <span role="status" className="info mt-2 block text-xs">
        Pediste cambiarlo a <b>{cambio.nombre_nuevo}</b>. Lo estamos revisando; mientras tanto se sigue viendo <b>{cambio.nombre_actual}</b>.{" "}
        <button
          type="button"
          disabled={cancelando}
          onClick={() => empezar(async () => setError((await cancelarCambioNombre(comercio)).error))}
          className="font-semibold underline"
        >
          {cancelando ? "Cancelando…" : "Cancelar el pedido"}
        </button>
        {error ? <span className="mt-1 block text-(--t-mal)">{error}</span> : null}
      </span>
    );
  return (
    <span className="mt-1.5 block text-xs text-(--t-suave)">
      {cambio?.estado === "rechazado" ? (
        <span className="mb-1 block">
          No lo cambiamos a <b>{cambio.nombre_nuevo}</b>: {cambio.motivo}
        </span>
      ) : null}
      Si lo cambiás, lo revisamos antes de que se vea.
    </span>
  );
}
