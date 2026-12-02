"use client";

import { useMemo, useState } from "react";
import { BotonEnviar } from "@/components/boton-enviar";
import { coincideExacto, palabrasBuscadas } from "@/lib/busqueda";
import { guardarMinimo } from "../gestion-acciones";

type Fila = { id: number; nombre: string; stock: number; minimo: number | null; proveedor: number | null };

// Todos los productos con cantidad exacta: mínimo y proveedor, uno por uno.
export function ListaMinimos({ productos, proveedores }: { productos: Fila[]; proveedores: { id: number; nombre: string }[] }) {
  const [busca, setBusca] = useState("");
  const [soloSin, setSoloSin] = useState(false);
  const lista = useMemo(() => {
    const palabras = palabrasBuscadas(busca);
    return productos.filter((p) => (!soloSin || p.minimo == null) && (!palabras.length || coincideExacto(p.nombre, palabras)));
  }, [busca, soloSin, productos]);

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2">
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto" className="campo max-w-xs flex-1 py-2" />
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={soloSin} onChange={(e) => setSoloSin(e.target.checked)} /> Solo los que no tienen mínimo
        </label>
      </div>
      <ul className="mt-2 divide-y divide-marino/10">
        {lista.slice(0, 300).map((p) => (
          // La clave cambia con lo guardado, así la fila muestra lo nuevo (y no lo que tenía al abrir).
          <li key={`${p.id}-${p.minimo}-${p.proveedor}`}>
            <form action={guardarMinimo} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <input type="hidden" name="producto" value={p.id} />
              <span className="min-w-0 flex-1 basis-48">
                <span className="block truncate font-semibold">{p.nombre}</span>
                <span className="text-xs text-marino/60">Hay {p.stock}</span>
              </span>
              <label className="flex items-center gap-1 text-xs">
                Mínimo
                <input name="minimo" type="number" min={0} max={99999} defaultValue={p.minimo ?? ""} placeholder="—" className="campo w-20 py-1.5" />
              </label>
              {proveedores.length ? (
                <select name="proveedor" defaultValue={p.proveedor ?? ""} aria-label={`Proveedor de ${p.nombre}`} className="campo w-40 py-1.5 text-xs">
                  <option value="">Sin proveedor</option>
                  {proveedores.map((pv) => (
                    <option key={pv.id} value={pv.id}>
                      {pv.nombre}
                    </option>
                  ))}
                </select>
              ) : null}
              <BotonEnviar enviando="…" className="rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5">
                Guardar
              </BotonEnviar>
            </form>
          </li>
        ))}
      </ul>
      {lista.length > 300 ? <p className="mt-2 text-xs text-marino/60">Mostrando 300 de {lista.length}. Buscá para encontrar el resto.</p> : null}
      {!lista.length ? <p className="mt-2 text-sm text-marino/60">No hay productos con esa búsqueda.</p> : null}
    </div>
  );
}
