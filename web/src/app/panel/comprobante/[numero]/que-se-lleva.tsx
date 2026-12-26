"use client";

import { useEffect, useState } from "react";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { ConVoz } from "@/components/con-voz";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { plataExacta } from "@/lib/formato";
import { importe, porUnidad, textoCantidad } from "@/lib/panel/peso";
import { productosParaCambio, type ProductoCambio } from "../../gestion-acciones";

export type Nuevo = { producto: ProductoCambio; cantidad: number; precio: string };

// En un cambio: buscar y elegir lo que se lleva, con cuánto y a qué precio.
export function QueSeLleva({ nuevos, alCambiar, precioPagado }: { nuevos: Nuevo[]; alCambiar: (n: Nuevo[]) => void; precioPagado: number | null }) {
  const [productos, setProductos] = useState<ProductoCambio[] | null>(null);
  const [falla, setFalla] = useState(false);
  const [busca, setBusca] = useState("");
  useEffect(() => {
    let sigue = true;
    productosParaCambio().then(
      (p) => sigue && setProductos(p),
      () => sigue && setFalla(true),
    );
    return () => {
      sigue = false;
    };
  }, []);

  const { lista, ...hallado } = busca.trim() ? buscarCorrigiendo(productos ?? [], (p) => p.texto, busca) : { lista: [], aprox: false, corregida: null };
  function sumar(p: ProductoCambio) {
    const ya = nuevos.some((n) => n.producto.id === p.id);
    alCambiar(ya ? nuevos.map((n) => (n.producto.id === p.id ? { ...n, cantidad: n.cantidad + 1 } : n)) : [...nuevos, { producto: p, cantidad: 1, precio: p.precio == null ? "" : String(p.precio) }]);
    setBusca("");
  }
  const poner = (id: number, c: Partial<Nuevo>) => alCambiar(nuevos.map((n) => (n.producto.id === id ? { ...n, ...c } : n)));

  return (
    <div>
      <h3 className="text-base font-bold">¿Qué se lleva?</h3>
      {nuevos.length ? (
        <ul className="divide-y divide-marino/10">
          {nuevos.map((n) => {
            const p = n.producto;
            return (
              <li key={p.id} className="py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 font-semibold">{p.nombre}</span>
                  <button type="button" onClick={() => alCambiar(nuevos.filter((x) => x !== n))} aria-label={`Sacar ${p.nombre}`} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg hover:bg-marino/5">
                    ✕
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <CampoCantidad valor={n.cantidad} alCambiar={(x) => poner(p.id, { cantidad: x })} unidad={p.unidad} max={9999} aria-label={`Cuánto se lleva de ${p.nombre}`} className="campo w-16 px-2 py-1.5 text-right font-bold" />
                  <span className="text-xs">× $</span>
                  <input value={n.precio} onChange={(e) => poner(p.id, { precio: e.target.value.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 12) })} inputMode="decimal" aria-label={`Precio de ${p.nombre}`} placeholder="Precio" className="campo w-24 px-2 py-1.5 text-right" />
                  <span className="text-xs text-marino/60">{porUnidad(p.unidad)}</span>
                  <b className="ml-auto whitespace-nowrap">{plataExacta(importe(Number(n.precio) || 0, n.cantidad))}</b>
                </div>
                {precioPagado != null && Number(n.precio) > precioPagado ? (
                  <button type="button" onClick={() => poner(p.id, { precio: String(precioPagado) })} className="mt-1.5 text-xs font-semibold text-marino/70 underline">
                    Dejarlo al precio que pagó ({plataExacta(precioPagado)})
                  </button>
                ) : null}
                {p.exacto && n.cantidad > (p.stock ?? 0) ? <p className="mt-1 text-xs text-[#c92a2a]">{p.stock ? `Según el stock quedan ${textoCantidad(p.stock, p.unidad)}.` : "Según el stock no queda."} Igual podés anotarlo.</p> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
      <form
        className="mt-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          // El lector de códigos termina con Enter: solo si es ese código, o queda uno solo tal cual.
          const p = (productos ?? []).find((x) => x.codigo && x.codigo === busca.trim()) ?? (!hallado.aprox && lista.length === 1 ? lista[0] : null);
          if (p) sumar(p);
        }}
      >
        <ConVoz>
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} disabled={!productos} placeholder={productos || falla ? "Buscá el producto o leé el código" : "Cargando tus productos…"} aria-label="Buscar qué se lleva" className="campo w-full py-2 pr-12 text-sm" />
        </ConVoz>
      </form>
      {falla ? <p className="mt-1.5 text-xs text-[#c92a2a]">No pudimos traer tus productos. Cerrá el cambio y volvé a abrirlo.</p> : null}
      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
      {busca.trim() && productos ? (
        lista.length ? (
          <ul className="mt-2 divide-y divide-marino/10 rounded-xl border border-marino/15 bg-white">
            {lista.slice(0, 8).map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => sumar(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-marino/5">
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{p.nombre}</span>
                    <span className="text-marino/60">{[p.detalle, p.exacto ? (p.stock ? `quedan ${textoCantidad(p.stock, p.unidad)}` : "sin stock") : ""].filter(Boolean).join(" · ")}</span>
                  </span>
                  <b className="whitespace-nowrap">{p.precio == null ? "Sin precio" : plataExacta(p.precio)}</b>
                </button>
              </li>
            ))}
            {lista.length > 8 ? <li className="px-3 py-1.5 text-xs text-marino/60">Hay {lista.length - 8} más: escribí un poco más para encontrarlo.</li> : null}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-marino/60">No hay productos con esa búsqueda.</p>
        )
      ) : null}
    </div>
  );
}
