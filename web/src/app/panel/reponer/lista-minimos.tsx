"use client";

import { useMemo, useState, useTransition } from "react";
import { coincideExacto, palabrasBuscadas } from "@/lib/busqueda";
import { guardarMinimoDe } from "../gestion-acciones";
import { ElegirProveedor, type Proveedor } from "./elegir-proveedor";

type Fila = { id: number; nombre: string; stock: number; minimo: number | null; proveedor: number | null };

// Todos los productos con cantidad exacta: mínimo y proveedor. Todo se guarda
// solo (sin botón "Guardar"); para asignar el proveedor a muchos de una vez,
// se tildan y se elige arriba.
export function ListaMinimos({ productos, proveedores }: { productos: Fila[]; proveedores: Proveedor[] }) {
  const [busca, setBusca] = useState("");
  const [sinMinimo, setSinMinimo] = useState(false);
  const [sinProveedor, setSinProveedor] = useState(false);
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const lista = useMemo(() => {
    const palabras = palabrasBuscadas(busca);
    return productos.filter(
      (p) => (!sinMinimo || p.minimo == null) && (!sinProveedor || p.proveedor == null) && (!palabras.length || coincideExacto(p.nombre, palabras)),
    );
  }, [busca, sinMinimo, sinProveedor, productos]);
  const visibles = lista.slice(0, 300);
  // Solo cuentan los tildados que siguen en la lista.
  const tildados = productos.filter((p) => elegidos.has(p.id)).map((p) => p.id);
  const todosVisibles = visibles.length > 0 && visibles.every((p) => elegidos.has(p.id));
  const nombreDe = new Map(proveedores.map((p) => [p.id, p.nombre]));

  function alternar(id: number) {
    setElegidos((e) => {
      const n = new Set(e);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto" className="campo max-w-xs flex-1 basis-48 py-2" />
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={sinProveedor} onChange={(e) => setSinProveedor(e.target.checked)} /> Sin proveedor
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={sinMinimo} onChange={(e) => setSinMinimo(e.target.checked)} /> Sin mínimo
        </label>
      </div>

      {/* Asignar a varios: queda pegado arriba mientras se baja por la lista. */}
      <div className="sticky top-0 z-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-marino/10">
        <label className="flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={todosVisibles}
            onChange={() =>
              setElegidos((e) => {
                const n = new Set(e);
                for (const p of visibles) {
                  if (todosVisibles) n.delete(p.id);
                  else n.add(p.id);
                }
                return n;
              })
            }
            className="h-4 w-4 accent-[#c2410c]"
          />
          {tildados.length ? `${tildados.length} ${tildados.length === 1 ? "elegido" : "elegidos"}` : "Elegir todos"}
        </label>
        {tildados.length ? (
          <>
            <span className="text-marino/70">Asignarles:</span>
            <ElegirProveedor key={tildados.join(",")} productos={tildados} proveedores={proveedores} etiqueta="Proveedor de los productos elegidos" varios />
            <button type="button" onClick={() => setElegidos(new Set())} className="text-xs underline">
              Ninguno
            </button>
          </>
        ) : (
          <span className="text-xs text-marino/60">Tildá varios productos para asignarles el mismo proveedor de una vez.</span>
        )}
      </div>

      <ul className="mt-2 divide-y divide-marino/10">
        {visibles.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 text-sm">
            <input type="checkbox" checked={elegidos.has(p.id)} onChange={() => alternar(p.id)} aria-label={`Elegir ${p.nombre}`} className="h-4 w-4 shrink-0 accent-[#c2410c]" />
            <span className="min-w-0 flex-1 basis-40">
              <span className="block truncate font-semibold">{p.nombre}</span>
              <span className="text-xs text-marino/60">
                Hay {p.stock}
                {p.proveedor != null && nombreDe.has(p.proveedor) ? ` · ${nombreDe.get(p.proveedor)}` : ""}
              </span>
            </span>
            <CampoMinimo key={`m${p.id}-${p.minimo}`} producto={p.id} nombre={p.nombre} minimo={p.minimo} />
            <ElegirProveedor key={`p${p.id}-${p.proveedor}`} productos={[p.id]} actual={p.proveedor} proveedores={proveedores} etiqueta={`Proveedor de ${p.nombre}`} />
          </li>
        ))}
      </ul>
      {lista.length > 300 ? <p className="mt-2 text-xs text-marino/60">Mostrando 300 de {lista.length}. Buscá para encontrar el resto.</p> : null}
      {!lista.length ? <p className="mt-2 text-sm text-marino/60">No hay productos con esa búsqueda.</p> : null}
    </div>
  );
}

// El mínimo se guarda al salir del campo (o con Enter).
function CampoMinimo({ producto, nombre, minimo }: { producto: number; nombre: string; minimo: number | null }) {
  const [valor, setValor] = useState(minimo == null ? "" : String(minimo));
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();

  function guardar() {
    const limpio = valor.trim();
    const n = limpio === "" ? null : Number(limpio.replace(",", "."));
    if (n != null && (!Number.isFinite(n) || n < 0)) {
      setAviso({ error: "Poné un número" });
      return;
    }
    if ((n == null ? null : Math.round(n)) === minimo) return;
    setAviso(null);
    empezar(async () => {
      try {
        const r = await guardarMinimoDe(producto, n);
        setAviso(r.error ? { error: r.error } : { ok: "✓" });
      } catch {
        setAviso({ error: "No se pudo guardar" });
      }
    });
  }

  return (
    <label className="flex items-center gap-1 text-xs">
      Mínimo
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={99999}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onBlur={guardar}
        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), e.currentTarget.blur())}
        placeholder="—"
        aria-label={`Mínimo de ${nombre}`}
        className="campo w-20 py-1.5"
      />
      {guardando ? <span className="text-marino/60">…</span> : null}
      {aviso?.ok ? <span className="font-semibold text-[#15803d]">{aviso.ok}</span> : null}
      {aviso?.error ? (
        <span role="alert" className="text-[#a61e1e]">
          {aviso.error}
        </span>
      ) : null}
    </label>
  );
}
