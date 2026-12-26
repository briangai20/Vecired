"use client";

import { useEffect, useState } from "react";
import { compartir } from "@/lib/compartir";
import { SITIO } from "@/lib/sitio";

// Botón redondo para compartir un producto o un comercio, al lado del corazón.
export function Compartir({ ruta, titulo, texto }: { ruta: string; titulo: string; texto: string }) {
  const [aviso, setAviso] = useState<"copiado" | "error" | null>(null);
  const url = SITIO + ruta;

  useEffect(() => {
    if (aviso !== "copiado") return;
    const t = setTimeout(() => setAviso(null), 2500);
    return () => clearTimeout(t);
  }, [aviso]);

  async function tocar() {
    const r = await compartir(
      { titulo, texto, url },
      {
        tactil: window.matchMedia("(pointer: coarse)").matches,
        share: navigator.share?.bind(navigator),
        copiar: navigator.clipboard?.writeText.bind(navigator.clipboard),
      },
    );
    setAviso(r === "compartido" ? null : r);
  }

  return (
    <span className="relative shrink-0">
      <button
        type="button"
        onClick={tocar}
        aria-label="Compartir"
        title="Compartir"
        className="grid h-10 w-10 place-items-center rounded-full border border-white/40 text-white transition hover:bg-white/10"
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="18" cy="5" r="3" />
          <circle cx="6" cy="12" r="3" />
          <circle cx="18" cy="19" r="3" />
          <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
        </svg>
      </button>
      {aviso ? (
        <span role="status" className="absolute top-full right-0 z-20 mt-2 w-max max-w-64 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-marino shadow-lg">
          {aviso === "copiado" ? (
            "✔ Enlace copiado"
          ) : (
            <>
              Copialo a mano:
              <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Enlace para compartir" className="mt-1 block w-56 rounded-lg border border-marino/30 px-2 py-1 font-normal" />
            </>
          )}
        </span>
      ) : null}
    </span>
  );
}
