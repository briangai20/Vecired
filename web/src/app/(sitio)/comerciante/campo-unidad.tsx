"use client";

import { UNIDADES, type Unidad } from "@/lib/panel/peso";

// Cómo se vende el producto. Por kilo, metro o litro, el campo de la cantidad
// del mismo formulario pasa a aceptar decimales.
export function CampoUnidad({ valor, className = "" }: { valor: string; className?: string }) {
  return (
    <label className={`block text-xs ${className}`}>
      Se vende
      <select
        name="unidad"
        defaultValue={valor}
        onChange={(e) => {
          const stock = e.target.form?.elements.namedItem("stock");
          if (stock instanceof HTMLInputElement) stock.step = e.target.value === "unidad" ? "1" : "0.001";
        }}
        className="campo mt-1"
      >
        {(Object.keys(UNIDADES) as Unidad[]).map((u) => (
          <option key={u} value={u}>
            {UNIDADES[u].t}
          </option>
        ))}
      </select>
    </label>
  );
}
