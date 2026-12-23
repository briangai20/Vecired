"use client";

import { useState, useTransition } from "react";
import { useConCodigo } from "@/components/panel/codigo";
import { guardarCambiosReponer, proveedorRapido } from "../gestion-acciones";

export type Proveedor = { id: number; nombre: string };
const NUEVO = "nuevo";

// Elegir el proveedor de uno o varios productos. Nada se guarda solo:
// - Con "alCambiar" (dentro de una lista con "Guardar cambios"), solo avisa
//   lo que se eligió y la lista lo guarda cuando el comerciante confirma.
// - Sin "alCambiar", muestra sus propios botones "Guardar" y "Cancelar".
// Con "+ Nuevo proveedor…" se suma uno con solo el nombre, sin salir de la pantalla.
export function ElegirProveedor({
  productos,
  actual = null,
  valor: controlado,
  alCambiar,
  proveedores,
  etiqueta,
  varios = false,
  className = "",
}: {
  productos: number[];
  actual?: number | null;
  valor?: number | null; // lo elegido sin guardar (cuando lo maneja la lista)
  alCambiar?: (proveedor: number | null) => void;
  proveedores: Proveedor[];
  etiqueta: string;
  // Para asignar a varios: arranca en "Elegí…" y no ofrece "Sin proveedor".
  varios?: boolean;
  className?: string;
}) {
  const [propio, setPropio] = useState<string>(actual == null ? "" : String(actual));
  const valor = alCambiar ? (controlado === undefined ? (actual == null ? "" : String(actual)) : controlado == null ? "" : String(controlado)) : propio;
  const [extra, setExtra] = useState<Proveedor[]>([]);
  const [creando, setCreando] = useState(false);
  const [nombre, setNombre] = useState("");
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const todos = [...proveedores, ...extra.filter((e) => !proveedores.some((p) => p.id === e.id))];
  const inicial = varios ? "" : actual == null ? "" : String(actual);
  const cambiado = !alCambiar && propio !== inicial && !(varios && propio === "");

  function elegir(id: number | null) {
    setAviso(null);
    if (alCambiar) alCambiar(id);
    else setPropio(id == null ? "" : String(id));
  }

  function guardar() {
    const id = propio ? Number(propio) : null;
    empezar(async () => {
      try {
        const r = await conCodigo(() => guardarCambiosReponer(productos.map((p) => ({ id: p, proveedor: id }))));
        if (r.error) setAviso({ error: r.error });
        else {
          setAviso({ ok: "✓ Guardado" });
          if (varios) setPropio("");
          setTimeout(() => setAviso(null), 1800);
        }
      } catch {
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
        elegir(r.id);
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
            else elegir(v ? Number(v) : null);
          }}
          aria-label={etiqueta}
          className={`campo w-48 max-w-full py-1.5 text-sm ${valor ? "" : "text-marino/60"} ${alCambiar && valor !== (actual == null ? "" : String(actual)) ? "ring-2 ring-naranja-vivo" : ""}`}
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
      {cambiado ? (
        <>
          <button type="button" onClick={guardar} disabled={guardando} className="boton rounded-lg px-3 py-1.5 text-xs font-semibold">
            {guardando ? "Guardando…" : "Guardar"}
          </button>
          <button type="button" onClick={() => setPropio(inicial)} disabled={guardando} className="text-xs underline">
            Cancelar
          </button>
        </>
      ) : null}
      {aviso?.ok ? <span className="text-xs font-semibold text-[#15803d]">{aviso.ok}</span> : null}
      {aviso?.error ? (
        <span role="alert" className="text-xs text-[#a61e1e]">
          {aviso.error}
        </span>
      ) : null}
    </div>
  );
}
