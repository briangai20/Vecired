"use client";

import { Children, useState, type ReactNode } from "react";

// Listas largas del panel: muestra las primeras y un botón "Ver más" para ir
// sumando, así la página no queda larguísima. Los hijos son los <li>.
export function VerMas({
  children,
  inicial = 10,
  paso = 20,
  className = "",
  como = "ul",
}: {
  children: ReactNode;
  inicial?: number;
  paso?: number;
  className?: string;
  como?: "ul" | "ol" | "div";
}) {
  const [cuantos, setCuantos] = useState(inicial);
  const todos = Children.toArray(children);
  const Etiqueta = como;
  const faltan = todos.length - cuantos;
  return (
    <>
      <Etiqueta className={className}>{todos.slice(0, cuantos)}</Etiqueta>
      {faltan > 0 ? <BotonVerMas faltan={faltan} alTocar={() => setCuantos((n) => n + paso)} /> : null}
      {faltan <= 0 && todos.length > inicial ? (
        <button type="button" onClick={() => setCuantos(inicial)} className="mt-2 w-full text-center text-xs text-marino/60 underline">
          Ver menos
        </button>
      ) : null}
    </>
  );
}

export function BotonVerMas({ faltan, alTocar, className = "" }: { faltan: number; alTocar: () => void; className?: string }) {
  return (
    <button type="button" onClick={alTocar} className={`mt-2 w-full rounded-xl border border-marino/15 py-2 text-sm font-semibold hover:bg-marino/5 ${className}`}>
      Ver más ({faltan === 1 ? "queda 1" : `quedan ${faltan}`})
    </button>
  );
}
