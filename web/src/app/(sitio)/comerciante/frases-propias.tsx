"use client";

import { useState, useTransition } from "react";
import { MAX_FRASES, MAX_LETRAS } from "@/lib/respuestas-rapidas";
import { guardarFrases } from "./acciones";

// Las frases que escribe el comercio: aparecen como botones en los mensajes de
// cada reserva, junto a las que ya vienen.
export function FrasesPropias({ comercioId, iniciales }: { comercioId: number; iniciales: string[] }) {
  const [frases, setFrases] = useState(iniciales);
  const [nueva, setNueva] = useState("");
  const [error, setError] = useState("");
  const [guardando, empezar] = useTransition();

  function guardar(lista: string[], alTerminar?: () => void) {
    setError("");
    empezar(async () => {
      const r = await guardarFrases(comercioId, lista).catch(() => ({ error: "Sin conexión. Probá de nuevo.", frases: undefined }));
      if (r.error || !r.frases) return setError(r.error ?? "No pudimos guardar. Probá de nuevo.");
      setFrases(r.frases);
      alTerminar?.();
    });
  }
  function agregar(e: React.FormEvent) {
    e.preventDefault();
    const t = nueva.trim();
    if (!t || guardando) return;
    if (frases.includes(t)) return setError("Esa frase ya está.");
    guardar([...frases, t], () => setNueva(""));
  }

  return (
    <details className="mt-4 rounded-xl border border-(--t-borde) px-3 py-2">
      <summary className="cursor-pointer text-sm font-semibold">💬 Tus frases para responder{frases.length ? ` (${frases.length})` : ""}</summary>
      <p className="mt-2 text-xs text-(--t-suave)">Aparecen como botones en los mensajes de cada reserva. Al tocarlas se escriben solas y las podés cambiar antes de enviar.</p>
      {frases.length ? (
        <ul className="mt-2 divide-y divide-(--t-borde)">
          {frases.map((f) => (
            <li key={f} className="flex items-start justify-between gap-2 py-2 text-sm">
              <span className="min-w-0 break-words">{f}</span>
              <button type="button" disabled={guardando} onClick={() => guardar(frases.filter((x) => x !== f))} className="shrink-0 rounded-lg px-2 py-1 text-xs text-(--t-suave) underline disabled:opacity-60">
                Borrar
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {frases.length < MAX_FRASES ? (
        <form onSubmit={agregar} className="mt-2 flex flex-wrap gap-2 pb-1">
          <input
            value={nueva}
            onChange={(e) => setNueva(e.target.value)}
            maxLength={MAX_LETRAS}
            aria-label="Frase nueva"
            placeholder="Ej.: Tocá el timbre del costado"
            className="campo min-w-0 basis-full sm:flex-1 sm:basis-auto"
          />
          <button disabled={guardando || !nueva.trim()} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
            {guardando ? "Guardando…" : "Agregar"}
          </button>
        </form>
      ) : (
        <p className="mt-2 pb-1 text-xs text-(--t-suave)">Llegaste a {MAX_FRASES} frases: para sumar otra, borrá alguna.</p>
      )}
      {error ? (
        <p role="alert" className="pb-1 text-xs text-(--t-mal)">
          {error}
        </p>
      ) : null}
    </details>
  );
}
