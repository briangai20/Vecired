"use client";

import { useState, useTransition } from "react";
import { desconectarMP } from "./acciones";

export function BotonDesconectar() {
  const [seguro, setSeguro] = useState(false);
  const [error, setError] = useState("");
  const [enviando, empezar] = useTransition();
  if (!seguro)
    return (
      <button type="button" onClick={() => setSeguro(true)} className="mt-4 text-sm text-(--t-suave) underline">
        Desconectar la cuenta
      </button>
    );
  return (
    <div className="mt-4 rounded-xl border border-(--t-borde) p-3 text-sm">
      <p>¿Desconectar Mercado Pago? Dejás de poder cobrar con QR desde VeciRed hasta que la vuelvas a conectar.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={enviando}
          onClick={() =>
            empezar(async () => {
              const r = await desconectarMP();
              if (r.error) setError(r.error);
              else setSeguro(false);
            })
          }
          className="rounded-xl bg-[#b42318] px-4 py-2 font-semibold text-white disabled:opacity-60"
        >
          {enviando ? "Desconectando…" : "Sí, desconectar"}
        </button>
        <button type="button" onClick={() => setSeguro(false)} className="rounded-xl border border-(--t-borde) px-4 py-2">
          No
        </button>
      </div>
      {error ? <p role="alert" className="mt-2 text-[#b42318]">{error}</p> : null}
    </div>
  );
}
