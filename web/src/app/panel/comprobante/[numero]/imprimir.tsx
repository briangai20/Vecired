"use client";

import { useEffect } from "react";

// Botón para imprimir (o guardar en PDF). Con `auto`, abre la impresión al llegar.
export function BotonImprimir({ auto }: { auto?: boolean }) {
  useEffect(() => {
    if (auto) {
      const t = setTimeout(() => window.print(), 300);
      return () => clearTimeout(t);
    }
  }, [auto]);
  return (
    <button type="button" onClick={() => window.print()} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
      Imprimir o guardar en PDF
    </button>
  );
}
