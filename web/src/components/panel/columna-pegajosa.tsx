"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Columna de una pantalla de dos columnas que acompaña al bajar: así la más
// corta no deja un hueco vacío al costado de la más larga. Si la columna es
// más alta que la pantalla, se queda pegada por abajo (se puede leer entera).
// La más larga no se mueve (ocupa todo el alto de la grilla).
export function ColumnaPegajosa({
  children,
  desde = "xl",
  className = "",
}: {
  children: ReactNode;
  desde?: "lg" | "xl";
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [arriba, setArriba] = useState(16);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () =>
      setArriba(Math.min(16, window.innerHeight - el.offsetHeight - 16));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    window.addEventListener("resize", medir);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);

  return (
    <div
      ref={ref}
      style={{ top: arriba }}
      className={`min-w-0 ${desde === "lg" ? "lg:sticky" : "xl:sticky"} ${className}`}
    >
      {children}
    </div>
  );
}
