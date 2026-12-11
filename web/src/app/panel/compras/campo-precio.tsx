"use client";

import { useEffect, useState, useTransition } from "react";
import { useConCodigo } from "@/components/panel/codigo";
import { montoTexto } from "@/lib/panel/factura";
import { guardarPreciosCompra } from "../gestion-acciones";

// Precios de compra editables: lo que se escribe queda marcado y se guarda
// recién con "Guardar cambios" (o se descarta). Nada se guarda solo.
export function usePreciosPendientes(productos: { id: number; precio: number | null }[]) {
  const [textos, setTextos] = useState<Record<number, string>>({});
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const antes = new Map(productos.map((p) => [p.id, p.precio == null ? null : Number(p.precio)]));

  const cambios = Object.entries(textos)
    .map(([id, t]) => ({ id: Number(id), texto: t.trim(), precio: t.trim() ? Number(montoTexto(t)) : null, valido: !t.trim() || montoTexto(t) !== "" }))
    .filter((c) => !c.valido || c.precio !== antes.get(c.id));
  const invalidos = cambios.filter((c) => !c.valido).length;

  useEffect(() => {
    if (!cambios.length) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [cambios.length]);

  function guardar() {
    if (!cambios.length) return;
    if (invalidos) return setAviso({ error: "Hay precios que no son números. Corregilos (quedan marcados en rojo)." });
    empezar(async () => {
      try {
        const r = await conCodigo(() => guardarPreciosCompra(cambios.map((c) => ({ id: c.id, precio: c.precio }))));
        if (r.error) setAviso({ error: r.error });
        else {
          setAviso({ ok: r.ok });
          setTextos({});
        }
      } catch {
        setAviso({ error: "No se pudo guardar. Revisá la conexión." });
      }
    });
  }

  return {
    valor: (id: number, precio: number | null) => textos[id] ?? (precio == null ? "" : String(precio)),
    cambiar: (id: number, t: string) => {
      setAviso(null);
      setTextos((x) => ({ ...x, [id]: t }));
    },
    marcado: (id: number) => cambios.some((c) => c.id === id),
    malo: (id: number) => cambios.some((c) => c.id === id && !c.valido),
    cuantos: cambios.length,
    descartar: () => setTextos({}),
    guardar,
    guardando,
    aviso,
  };
}

export type Pendientes = ReturnType<typeof usePreciosPendientes>;

export function CampoPrecio({ producto, nombre, precio, pendientes }: { producto: number; nombre: string; precio: number | null; pendientes: Pendientes }) {
  return (
    <span className="flex items-center justify-end gap-1 text-xs">
      <span className="text-marino/60">$</span>
      <input
        value={pendientes.valor(producto, precio)}
        onChange={(e) => pendientes.cambiar(producto, e.target.value)}
        inputMode="decimal"
        placeholder="—"
        aria-label={`Precio de compra de ${nombre}`}
        className={`campo w-28 py-1.5 text-right ${pendientes.malo(producto) ? "ring-2 ring-[#c92a2a]" : pendientes.marcado(producto) ? "ring-2 ring-naranja-vivo" : ""}`}
      />
    </span>
  );
}

export function BarraGuardar({ pendientes }: { pendientes: Pendientes }) {
  if (!pendientes.cuantos && !pendientes.aviso) return null;
  return (
    <div className="sticky bottom-20 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-marino px-4 py-3 text-sm text-white shadow-xl lg:bottom-4">
      {pendientes.cuantos ? (
        <>
          <span className="min-w-0 flex-1 font-semibold">
            {pendientes.cuantos} {pendientes.cuantos === 1 ? "precio sin guardar" : "precios sin guardar"}
          </span>
          <button type="button" onClick={pendientes.descartar} disabled={pendientes.guardando} className="rounded-xl border border-white/40 px-3 py-2 font-semibold hover:bg-white/10">
            Descartar
          </button>
          <button type="button" onClick={pendientes.guardar} disabled={pendientes.guardando} className="boton rounded-xl px-4 py-2 font-bold">
            {pendientes.guardando ? "Guardando…" : "Guardar cambios"}
          </button>
        </>
      ) : null}
      {pendientes.aviso?.ok ? <span className="font-semibold">✓ {pendientes.aviso.ok}</span> : null}
      {pendientes.aviso?.error ? (
        <span role="alert" className="font-semibold text-[#ffb4b4]">
          {pendientes.aviso.error}
        </span>
      ) : null}
    </div>
  );
}
