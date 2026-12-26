"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buscadorDeRepetidos, type DatosProducto } from "@/lib/repetidos";

export type ProductoPropio = DatosProducto & { id: number; detalle: string };

export const VER_PRODUCTO = "vecired:ver-producto"; // lo escucha herramientas-productos.tsx

// Mientras se carga un producto nuevo, avisa si ya hay uno que dice lo mismo.
// Es solo un aviso: se puede agregar igual (hay quien usa el mismo nombre a propósito).
// alAbrir: revisa apenas se abre (el nombre vino cargado desde el mostrador).
export function AvisoRepetido({ propios, alAbrir = false }: { propios: ProductoPropio[]; alAbrir?: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const [nuevo, setNuevo] = useState<DatosProducto | null>(null);
  const buscar = useMemo(() => buscadorDeRepetidos(propios), [propios]);
  const parecidos = useMemo(() => (nuevo ? buscar(nuevo) : []), [buscar, nuevo]);

  useEffect(() => {
    const form = caja.current?.closest("form");
    if (!form) return;
    const leer = () => {
      const d = new FormData(form);
      const v = (k: string) => String(d.get(k) ?? "");
      setNuevo({ nombre: v("nombre"), marca: v("marca"), medida: v("medida"), color: v("color") });
    };
    const limpiar = () => setNuevo(null); // al agregarlo, el formulario se vacía
    form.addEventListener("input", leer);
    form.addEventListener("reset", limpiar);
    if (alAbrir) leer();
    return () => {
      form.removeEventListener("input", leer);
      form.removeEventListener("reset", limpiar);
    };
  }, [alAbrir]);

  return (
    <div ref={caja} role="status" className="empty:hidden sm:col-span-2 lg:col-span-3 xl:col-span-5">
      {parecidos.length ? (
        <div className="rounded-xl border-l-4 border-[#b45309] bg-[#b45309]/10 px-3 py-2 text-sm">
          <p className="font-semibold">{parecidos.length === 1 ? "Ya tenés uno parecido:" : `Ya tenés ${parecidos.length} parecidos:`}</p>
          <ul className="mt-1 space-y-1">
            {parecidos.slice(0, 3).map((p) => (
              <li key={p.id} className="flex flex-wrap items-baseline gap-x-3">
                <span className="min-w-0 break-words">
                  <b>{p.nombre}</b> · {p.detalle}
                </span>
                <button type="button" onClick={() => window.dispatchEvent(new CustomEvent(VER_PRODUCTO, { detail: { id: p.id, nombre: p.nombre } }))} className="py-1 font-semibold text-[#c2410c] underline">
                  Ir a ese
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-(--t-suave)">Si es otro producto, seguí y agregalo igual.</p>
        </div>
      ) : null}
    </div>
  );
}
