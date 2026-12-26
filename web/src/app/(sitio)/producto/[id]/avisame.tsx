"use client";

import Link from "next/link";
import { useState } from "react";
import { supabaseNavegador } from "@/lib/supabase/navegador";

// "Avisame cuando haya", en un producto agotado. La base manda el aviso una sola
// vez, cuando vuelve a tener stock (supabase/71_avisame_cuando_haya.sql).
export function Avisame({ productoId, anotado, conSesion }: { productoId: number; anotado: boolean; conSesion: boolean }) {
  const [espera, setEspera] = useState(anotado);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clase = "mt-3 block w-full rounded-xl border border-naranja-vivo bg-naranja/15 px-4 py-3 text-center text-sm font-semibold transition hover:bg-naranja/30 disabled:opacity-60";

  if (!conSesion) {
    return (
      <>
        <Link href={`/ingresar?siguiente=${encodeURIComponent(`/producto/${productoId}`)}`} className={clase}>
          🔔 Avisame cuando haya
        </Link>
        <p className="mt-2 text-xs text-white/75">Para que te avisemos, ingresá o creá tu cuenta.</p>
      </>
    );
  }

  async function cambiar() {
    if (ocupado) return;
    setOcupado(true);
    setError(null);
    try {
      const { data, error: e } = await supabaseNavegador().rpc("esperar_stock", { p_producto: productoId, p_quiero: !espera });
      if (e) setError(e.code === "P0001" ? e.message : "No pudimos guardarlo. Probá de nuevo en un rato.");
      else setEspera(!!data);
    } catch {
      setError("Sin conexión. Probá de nuevo.");
    }
    setOcupado(false);
  }

  return (
    <div>
      {espera ? (
        <div role="status" className="mt-3 rounded-xl border border-naranja-vivo bg-naranja/15 px-4 py-3 text-sm">
          <p className="font-semibold">🔔 Te avisamos cuando vuelva</p>
          <p className="mt-1 text-xs text-white/80">Te llega a la campanita y, si activaste los avisos, también a tu celular o compu.</p>
          <button type="button" onClick={cambiar} disabled={ocupado} className="mt-2 text-xs font-semibold underline disabled:opacity-60">
            {ocupado ? "Cancelando…" : "Ya no me avises"}
          </button>
        </div>
      ) : (
        <button type="button" onClick={cambiar} disabled={ocupado} className={clase}>
          {ocupado ? "Guardando…" : "🔔 Avisame cuando haya"}
        </button>
      )}
      {error ? (
        <p role="alert" className="mt-2 text-sm font-semibold text-naranja-vivo">
          {error}
        </p>
      ) : null}
    </div>
  );
}
