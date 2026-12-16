"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

// Botón de guardar de un formulario que avisa al lado: "Guardando…" mientras
// tanto, y después "Guardado" o el motivo si no se pudo. El error lo deja la
// acción en la dirección (?error=…&vez=…, ver irConError en acciones.ts).
export function BotonGuardar({ texto, listo = "Guardado", producto }: { texto: string; listo?: string; producto?: number }) {
  const { pending } = useFormStatus();
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  const enviando = useRef(false);
  const vezAntes = useRef<string | null>(null);
  const aviso = useRef<HTMLSpanElement>(null);

  // Si la página se volvió a armar por un error de este producto, el error se
  // muestra acá y la pantalla baja hasta él (abriendo lo que lo tenga plegado).
  useEffect(() => {
    if (!producto) return;
    const q = new URLSearchParams(window.location.search);
    if (q.get("producto") !== String(producto) || !q.get("vez")) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResultado({ ok: false, texto: q.get("error") ?? "No se pudo guardar. Probá de nuevo." });
    for (let d = aviso.current?.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
    requestAnimationFrame(() => aviso.current?.scrollIntoView({ block: "center" }));
    // Que al recargar la página no vuelva a aparecer.
    q.delete("producto");
    window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q}${window.location.hash}`);
  }, [producto]);

  useEffect(() => {
    const q = () => new URLSearchParams(window.location.search);
    if (pending) {
      enviando.current = true;
      vezAntes.current = q().get("vez");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResultado(null);
      return;
    }
    if (!enviando.current) return;
    enviando.current = false;
    const vez = q().get("vez");
    const fallo = !!vez && vez !== vezAntes.current;
    setResultado(fallo ? { ok: false, texto: q().get("error") ?? "No se pudo guardar. Probá de nuevo." } : { ok: true, texto: listo });
    if (fallo) return;
    const t = setTimeout(() => setResultado(null), 4000);
    return () => clearTimeout(t);
  }, [pending, listo]);

  return (
    <>
      <button disabled={pending} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
        {pending ? "Guardando…" : texto}
      </button>
      <span ref={aviso} role="status" aria-live="polite" className="self-center text-sm">
        {resultado ? (
          <span className={`font-semibold break-words ${resultado.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>
            {resultado.ok ? "✔ " : "✖ "}
            {resultado.texto}
          </span>
        ) : null}
      </span>
    </>
  );
}
