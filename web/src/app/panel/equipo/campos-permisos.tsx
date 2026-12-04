"use client";

import { useState } from "react";

const EXTRA = [
  { v: "productos", t: "Productos, stock y ofertas", soloEmpleado: true },
  { v: "numeros", t: "Números y estadísticas" },
  { v: "comercio", t: "Mi comercio (datos, horario, días cerrados)" },
];

// Rol y permisos sueltos. El encargado ya maneja productos; al empleado se le
// pueden sumar. Equipo y plan son siempre solo del dueño.
export function CamposPermisos({ rol: rolInicial = "empleado", permisos = [] }: { rol?: "encargado" | "empleado"; permisos?: string[] }) {
  const [rol, setRol] = useState(rolInicial);
  return (
    <div className="space-y-2 text-sm">
      <div role="radiogroup" aria-label="Rol" className="grid gap-2 sm:grid-cols-2">
        {[
          { v: "empleado", t: "Empleado", d: "Vende en el mostrador y atiende reservas, preguntas y reseñas." },
          { v: "encargado", t: "Encargado", d: "Lo del empleado, más productos, stock, ofertas, anular ventas y hacer devoluciones." },
        ].map((o) => (
          <label key={o.v} className="flex cursor-pointer items-start gap-2 rounded-xl border border-marino/15 p-3 has-[:checked]:border-naranja has-[:checked]:bg-naranja/10">
            <input type="radio" name="rol" value={o.v} checked={rol === o.v} onChange={() => setRol(o.v as typeof rol)} className="mt-1 accent-[#d9480f]" />
            <span>
              <span className="font-semibold">{o.t}</span>
              <span className="block text-xs text-marino/65">{o.d}</span>
            </span>
          </label>
        ))}
      </div>
      <fieldset>
        <legend className="text-xs font-semibold text-marino/70">También puede ver o cambiar:</legend>
        <div className="mt-1 flex flex-col gap-1.5">
          {EXTRA.filter((x) => !(x.soloEmpleado && rol === "encargado")).map((x) => (
            <label key={x.v} className="flex items-center gap-2">
              <input type="checkbox" name="permisos" value={x.v} defaultChecked={permisos.includes(x.v)} className="h-4 w-4 accent-[#d9480f]" />
              {x.t}
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
