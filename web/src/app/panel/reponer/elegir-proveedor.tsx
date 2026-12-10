"use client";

import { useState, useTransition } from "react";
import { asignarProveedor, proveedorRapido } from "../gestion-acciones";

export type Proveedor = { id: number; nombre: string };
const NUEVO = "nuevo";

// Elegir el proveedor de uno o varios productos: se guarda apenas se elige
// (sin botón "Guardar"). Con "+ Nuevo proveedor…" se suma uno con solo el
// nombre, sin salir de la pantalla.
export function ElegirProveedor({
  productos,
  actual = null,
  proveedores,
  etiqueta,
  varios = false,
  className = "",
}: {
  productos: number[];
  actual?: number | null;
  proveedores: Proveedor[];
  etiqueta: string;
  // Para asignar a varios: arranca en "Elegí…" y no ofrece "Sin proveedor".
  varios?: boolean;
  className?: string;
}) {
  const [valor, setValor] = useState(actual == null ? "" : String(actual));
  const [extra, setExtra] = useState<Proveedor[]>([]);
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const todos = [...proveedores, ...extra.filter((e) => !proveedores.some((p) => p.id === e.id))];

  function guardar(id: number | null, antes: string) {
    setValor(id == null ? "" : String(id));
    setAviso(null);
    empezar(async () => {
      try {
        const r = await asignarProveedor(productos, id);
        if (r.error) {
          setValor(antes);
          setAviso({ error: r.error });
        } else {
          setAviso({ ok: "✓ Guardado" });
          if (varios) setValor("");
          setTimeout(() => setAviso(null), 1800);
        }
      } catch {
        setValor(antes);
        setAviso({ error: "No se pudo guardar. Revisá la conexión." });
      }
    });
  }

  function crear() {
    const n = nombre.trim();
    if (!n) return;
    setAviso(null);
    empezar(async () => {
      try {
        const r = await proveedorRapido(n);
        if (r.error || !r.id) {
          setAviso({ error: r.error ?? "No se pudo sumar el proveedor." });
          return;
        }
        setExtra((e) => [...e, { id: r.id!, nombre: r.ok ?? n }]);
        setCreando(false);
        setNombre("");
        guardar(r.id, valor);
      } catch {
        setAviso({ error: "No se pudo sumar el proveedor. Revisá la conexión." });
      }
    });
  }

  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${className}`}>
      {creando ? (
        <span className="flex items-center gap-1">
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                crear();
              }
              if (e.key === "Escape") setCreando(false);
            }}
            maxLength={80}
            placeholder="Nombre del proveedor"
            aria-label="Nombre del proveedor nuevo"
            className="campo w-44 py-1.5 text-sm"
          />
          <button type="button" onClick={crear} disabled={guardando || !nombre.trim()} className="boton rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50">
            Sumar
          </button>
          <button type="button" onClick={() => setCreando(false)} className="px-1 py-1.5 text-xs underline">
            Cancelar
          </button>
        </span>
      ) : (
        <select
          value={valor}
          disabled={guardando}
          onChange={(e) => {
            const v = e.target.value;
            if (v === NUEVO) setCreando(true);
            else if (v === "" && varios) return;
            else guardar(v ? Number(v) : null, valor);
          }}
          aria-label={etiqueta}
          className={`campo w-48 py-1.5 text-sm ${valor ? "" : "text-marino/60"}`}
        >
          <option value="">{varios ? "Elegí el proveedor…" : "Sin proveedor"}</option>
          {todos.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
          <option value={NUEVO}>+ Nuevo proveedor…</option>
        </select>
      )}
      {guardando ? <span className="text-xs text-marino/60">Guardando…</span> : null}
      {aviso?.ok ? <span className="text-xs font-semibold text-[#15803d]">{aviso.ok}</span> : null}
      {aviso?.error ? (
        <span role="alert" className="text-xs text-[#a61e1e]">
          {aviso.error}
        </span>
      ) : null}
    </div>
  );
}
