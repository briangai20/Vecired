"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { claseReconocedor, limpiarDictado, mensajeDeVoz, type Reconocedor } from "@/lib/voz";

const nada = () => () => {};

// Micrófono para buscar hablando. Va adentro de un contenedor "relative": el
// cartelito cuelga abajo, a lo ancho. Si el navegador no puede, no aparece.
export function BotonVoz({
  alEscuchar,
  alTerminar,
  apagado = false,
  className = "",
}: {
  /** Lo que va entendiendo, mientras se habla. */
  alEscuchar: (texto: string) => void;
  /** Lo que se dijo, cuando termina. */
  alTerminar: (texto: string) => void;
  apagado?: boolean;
  className?: string;
}) {
  const hay = useSyncExternalStore(nada, () => !!claseReconocedor(), () => false);
  const [escuchando, setEscuchando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const actual = useRef<Reconocedor | null>(null);
  // Lo último que pasó el buscador, para usarlo cuando el navegador contesta.
  const avisar = useRef({ alEscuchar, alTerminar });
  useEffect(() => {
    avisar.current = { alEscuchar, alTerminar };
  });

  // Al irse de la página se apaga el micrófono.
  useEffect(
    () => () => {
      const r = actual.current;
      actual.current = null;
      r?.abort();
    },
    [],
  );

  // El aviso de lo que falló se va solo.
  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(t);
  }, [aviso]);

  if (!hay) return null;

  function tocar() {
    if (actual.current) return actual.current.stop(); // termina y busca lo que se dijo hasta ahí
    const Clase = claseReconocedor();
    if (!Clase) return;
    const r = new Clase();
    let texto = "";
    let fallo = false;
    r.lang = "es-AR";
    r.interimResults = true;
    r.continuous = false;
    r.onresult = (e) => {
      if (actual.current !== r) return;
      texto = limpiarDictado(
        Array.from(e.results)
          .map((x) => x[0].transcript)
          .join(" "),
      );
      if (texto) avisar.current.alEscuchar(texto);
    };
    r.onerror = (e) => {
      if (actual.current !== r) return;
      fallo = true;
      setAviso(mensajeDeVoz(e.error));
    };
    r.onend = () => {
      if (actual.current !== r) return;
      actual.current = null;
      setEscuchando(false);
      if (texto) {
        setAviso(null);
        avisar.current.alTerminar(texto);
      } else if (!fallo) setAviso(mensajeDeVoz("no-speech"));
    };
    setAviso(null);
    actual.current = r;
    try {
      r.start();
      setEscuchando(true);
    } catch {
      actual.current = null;
      setAviso(mensajeDeVoz("otro"));
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={tocar}
        disabled={apagado}
        aria-label={escuchando ? "Terminar de hablar" : "Buscar hablando"}
        aria-pressed={escuchando}
        title={escuchando ? "Terminar de hablar" : "Buscar hablando"}
        className={`grid h-9 w-9 place-items-center rounded-lg transition disabled:opacity-40 ${escuchando ? "animate-pulse bg-naranja text-white" : "text-marino/70 hover:bg-marino/10 hover:text-marino"} ${className}`}
      >
        <svg aria-hidden viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="9" y="3" width="6" height="11" rx="3" />
          <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />
        </svg>
      </button>
      {escuchando || aviso ? (
        <span role="status" className="absolute inset-x-0 top-full z-50 mt-1 block rounded-xl border border-marino/10 bg-white px-4 py-2.5 text-sm text-marino shadow-xl shadow-black/30">
          {escuchando ? "🎙️ Te escuchamos… decí qué estás buscando." : aviso}
        </span>
      ) : null}
    </>
  );
}
