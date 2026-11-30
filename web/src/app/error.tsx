"use client";

import Link from "next/link";
import { useEffect } from "react";
import { reportarError } from "@/lib/reportar-error";

// Si algo falla al mostrar una página: un mensaje claro y un botón para
// reintentar. El error se avisa por mail (los del servidor, desde el servidor).
export default function ErrorPagina({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => reportarError(error, "Pantalla de error"), [error]);
  return (
    <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
      <p className="text-4xl" aria-hidden>
        😕
      </p>
      <h1 className="mt-2 text-xl font-bold">Algo salió mal</h1>
      <p className="mt-2 text-sm text-white/85">No pudimos mostrar esta parte. Ya nos llegó el aviso. Probá de nuevo en un momento.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={() => retry()} className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
          Probar de nuevo
        </button>
        <Link href="/" className="rounded-xl border border-white/40 px-5 py-2.5 text-sm hover:bg-white/10">
          Ir al inicio
        </Link>
      </div>
    </div>
  );
}
