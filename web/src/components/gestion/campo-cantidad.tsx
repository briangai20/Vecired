"use client";

import { useState } from "react";
import { filtrarCantidad, leerCantidad, textoCantidad, UNIDADES, unidadDe, vaSuelto } from "@/lib/panel/peso";

// Un campo de cantidad: entero si el producto va por unidad, con hasta 3
// decimales (y "kg", "m" o "l" al lado) si va por peso. Mientras se escribe
// guarda el texto, para poder poner "0," sin que se borre.
export function CampoCantidad({
  valor,
  alCambiar,
  unidad,
  max = 99999,
  cero = false,
  vacio = false,
  className = "",
  ...resto
}: {
  valor: number | null;
  alCambiar: (n: number) => void;
  unidad?: string | null;
  max?: number;
  cero?: boolean; // deja poner 0 (o borrarlo); si no, vuelve a lo que había
  vacio?: boolean; // el 0 se muestra vacío
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "max">) {
  const [texto, setTexto] = useState<string | null>(null);
  const suelto = vaSuelto(unidad);
  const campo = (
    <input
      {...resto}
      value={texto ?? (valor == null || (vacio && !valor) ? "" : textoCantidad(valor))}
      onChange={(e) => {
        const t = filtrarCantidad(e.target.value, unidad, String(max).length);
        setTexto(t);
        const n = Math.min(max, leerCantidad(t, unidad) ?? 0);
        if (n > 0 || cero) alCambiar(n);
      }}
      onBlur={() => setTexto(null)}
      inputMode={suelto ? "decimal" : "numeric"}
      className={className}
    />
  );
  if (!suelto) return campo;
  return (
    <span className="inline-flex items-center gap-1">
      {campo}
      <span className="text-xs">{UNIDADES[unidadDe(unidad)].sufijo}</span>
    </span>
  );
}
