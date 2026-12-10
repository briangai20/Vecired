"use client";

import { useState, useTransition } from "react";
import { montoTexto } from "@/lib/panel/factura";
import { guardarPrecioCompra } from "../gestion-acciones";

// El precio de compra de un producto: se guarda al salir del campo (o con Enter).
export function CampoPrecio({ producto, nombre, precio }: { producto: number; nombre: string; precio: number | null }) {
  const [valor, setValor] = useState(precio == null ? "" : String(precio));
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();

  function guardar() {
    const limpio = valor.trim();
    const texto = montoTexto(limpio);
    if (limpio && !texto) {
      setAviso({ error: "Poné un número" });
      return;
    }
    const n = texto ? Number(texto) : null;
    if (n === (precio == null ? null : Number(precio))) return;
    setAviso(null);
    empezar(async () => {
      try {
        const r = await guardarPrecioCompra(producto, n);
        setAviso(r.error ? { error: r.error } : { ok: "✓" });
      } catch {
        setAviso({ error: "No se pudo guardar" });
      }
    });
  }

  return (
    <span className="flex items-center justify-end gap-1 text-xs">
      <span className="text-marino/60">$</span>
      <input
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Precio de compra de ${nombre}`}
        className="campo w-28 py-1.5 text-right"
      />
      <span className="w-3">
        {guardando ? "…" : aviso?.ok ? <span className="font-semibold text-[#15803d]">{aviso.ok}</span> : null}
      </span>
      {aviso?.error ? (
        <span role="alert" className="text-[#a61e1e]">
          {aviso.error}
        </span>
      ) : null}
    </span>
  );
}
