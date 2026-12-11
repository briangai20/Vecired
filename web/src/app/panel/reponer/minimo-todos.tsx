"use client";

import { useActionState, useState } from "react";
import { minimoParaTodos } from "../gestion-acciones";

// El mismo mínimo para todos los productos de una vez: a los que no tienen, o
// a todos (también a los que ya tienen otro). Antes de guardar se confirma.
export function MinimoParaTodos({ sinMinimo, total }: { sinMinimo: number; total: number }) {
  const [estado, accion, guardando] = useActionState(minimoParaTodos, {});
  const [minimo, setMinimo] = useState("3");
  const [a, setA] = useState<"sin" | "todos">(sinMinimo ? "sin" : "todos");
  const [confirmando, setConfirmando] = useState(false);
  const cuantos = a === "todos" ? total : sinMinimo;
  return (
    <form action={accion} onSubmit={() => setConfirmando(false)} className="flex flex-wrap items-center gap-2 text-sm">
      <label className="flex items-center gap-1.5">
        Mínimo
        <input name="minimo" type="number" min={0} max={9999} value={minimo} onChange={(e) => setMinimo(e.target.value)} className="campo w-20 py-1.5" />
      </label>
      <select name="a" value={a} onChange={(e) => setA(e.target.value as "sin" | "todos")} aria-label="A qué productos" className="campo w-auto py-1.5">
        {sinMinimo ? <option value="sin">a los que no tienen ({sinMinimo})</option> : null}
        <option value="todos">a todos por igual ({total})</option>
      </select>
      {confirmando ? (
        <span className="flex flex-wrap items-center gap-2 rounded-xl bg-naranja/15 px-2 py-1">
          <span>
            ¿Poner mínimo {minimo || 0} a {cuantos} {cuantos === 1 ? "producto" : "productos"}?{a === "todos" ? " Se reemplaza el que tenían." : ""}
          </span>
          <button disabled={guardando} className="boton rounded-lg px-3 py-1.5 text-xs font-bold">
            {guardando ? "Guardando…" : "Sí, guardar"}
          </button>
          <button type="button" onClick={() => setConfirmando(false)} className="text-xs underline">
            No
          </button>
        </span>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)} disabled={!minimo || !cuantos} className="boton rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-50">
          Aplicar
        </button>
      )}
      {estado.ok ? <span className="text-xs font-semibold text-[#15803d]">{estado.ok}</span> : null}
      {estado.error ? <span className="text-xs text-[#c92a2a]">{estado.error}</span> : null}
    </form>
  );
}
