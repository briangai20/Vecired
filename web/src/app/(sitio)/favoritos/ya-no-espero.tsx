"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { supabaseNavegador } from "@/lib/supabase/navegador";

// Cancela un "Avisame cuando haya" desde la lista de Favoritos.
export function YaNoEspero({ productoId, nombre }: { productoId: number; nombre: string }) {
  const router = useRouter();
  const [error, setError] = useState(false);
  const [ocupado, empezar] = useTransition();
  const cancelar = () =>
    empezar(async () => {
      setError(false);
      try {
        const { error: e } = await supabaseNavegador().rpc("esperar_stock", { p_producto: productoId, p_quiero: false });
        if (e) setError(true);
        else router.refresh();
      } catch {
        setError(true);
      }
    });
  return (
    <>
      <button type="button" onClick={cancelar} disabled={ocupado} aria-label={`Ya no me avises de ${nombre}`} className="mt-1.5 w-full rounded-xl border border-white/30 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-60">
        {ocupado ? "Cancelando…" : "Ya no me avises"}
      </button>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-[#ffb4a2]">
          No se pudo cancelar. Probá de nuevo.
        </p>
      ) : null}
    </>
  );
}
