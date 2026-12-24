"use client";

import { useState } from "react";
import type { Presupuesto } from "@/lib/panel/presupuestos";

export type DatosFormPresupuesto = { nombre: string; telefono: string; dias: number; nota: string };

// Los datos del presupuesto. Los productos, la lista de precios y el medio de
// pago salen de la venta que está armada en el mostrador; el logo y los datos
// del comercio se ponen solos.
export function FormPresupuesto({
  inicial,
  sugerido,
  alGuardar,
  alCerrar,
  guardando,
}: {
  inicial: Presupuesto | null;
  sugerido?: { nombre: string; telefono?: string | null } | null;
  alGuardar: (d: DatosFormPresupuesto) => void;
  alCerrar?: () => void;
  guardando: boolean;
}) {
  const [nombre, setNombre] = useState(inicial?.nombre ?? sugerido?.nombre ?? "");
  const [telefono, setTelefono] = useState(inicial?.telefono ?? sugerido?.telefono ?? "");
  const [dias, setDias] = useState("7");
  const [nota, setNota] = useState(inicial?.nota ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        alGuardar({ nombre: nombre.trim(), telefono: telefono.trim(), dias: Number(dias) || 0, nota: nota.trim() });
      }}
      className="mt-3 space-y-2.5 rounded-xl border border-naranja-vivo/50 bg-white/70 p-3 text-xs"
    >
      <p className="text-sm font-bold">{inicial ? `Presupuesto N.º ${inicial.numero}` : "Hacer un presupuesto"}</p>
      <div className="grid grid-cols-2 gap-2">
        <label>
          Para quién (opcional)
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={80} autoComplete="off" className="campo mt-1 py-1.5" />
        </label>
        <label>
          WhatsApp (opcional)
          <input value={telefono} onChange={(e) => setTelefono(e.target.value)} inputMode="tel" maxLength={30} autoComplete="off" className="campo mt-1 py-1.5" />
        </label>
      </div>
      <label className="flex items-center gap-2">
        Los precios valen por
        <input value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 3))} inputMode="numeric" required className="campo w-16 py-1.5 text-center" />
        días
      </label>
      <label className="block">
        Aclaraciones para el cliente (opcional)
        <textarea value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} rows={2} placeholder="Seña del 30 %, entrega en 5 días, no incluye colocación…" className="campo mt-1 py-1.5" />
      </label>
      <p className="text-(--t-suave)">Sale con el logo y los datos de tu comercio. No baja el stock ni entra a la caja.</p>
      <div className="flex items-center gap-3">
        <button disabled={guardando} className="boton flex-1 rounded-xl py-2.5 text-sm font-bold">
          {guardando ? "Guardando…" : inicial ? "Guardar cambios" : "Hacer el presupuesto"}
        </button>
        {alCerrar ? (
          <button type="button" onClick={alCerrar} className="underline">
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}
