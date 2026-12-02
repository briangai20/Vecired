"use client";

import { useActionState, useState } from "react";
import { DIAS } from "@/lib/panel/gestion";
import { guardarProveedor } from "../gestion-acciones";

type Proveedor = { id: number; nombre: string; contacto: string | null; whatsapp: string | null; dias: number[]; nota: string | null };

// Alta o cambio de un proveedor (se abre en el lugar, sin salir de la pantalla).
export function FormProveedor({ proveedor, textoBoton }: { proveedor?: Proveedor; textoBoton: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, guardando] = useActionState(guardarProveedor, {});
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={proveedor ? "rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5" : "boton rounded-xl px-4 py-2.5 text-sm font-semibold"}
      >
        {textoBoton}
      </button>
    );
  }
  return (
    <form
      key={proveedor ? "editar" : (estado.ok ?? "nuevo")}
      action={accion}
      className="mt-2 w-full space-y-2 rounded-xl border border-marino/10 bg-marino/[0.03] p-3 text-xs"
    >
      {proveedor ? <input type="hidden" name="id" value={proveedor.id} /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2">
          Nombre
          <input name="nombre" required maxLength={80} defaultValue={proveedor?.nombre} placeholder="Ej.: Distribuidora Norte" className="campo mt-1 py-1.5" />
        </label>
        <label>
          Contacto
          <input name="contacto" maxLength={60} defaultValue={proveedor?.contacto ?? ""} placeholder="Ej.: Gustavo" className="campo mt-1 py-1.5" />
        </label>
        <label>
          WhatsApp
          <input name="whatsapp" maxLength={30} inputMode="tel" defaultValue={proveedor?.whatsapp ?? ""} placeholder="11 2345 6789" className="campo mt-1 py-1.5" />
        </label>
      </div>
      <fieldset>
        <legend>Qué días pasa</legend>
        <div className="mt-1 flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d} className="flex items-center gap-1 rounded-lg border border-marino/15 bg-white px-2 py-1">
              <input type="checkbox" name="dias" value={d} defaultChecked={proveedor?.dias.includes(d)} />
              {DIAS[d].slice(0, 3)}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        Nota (opcional)
        <input name="nota" maxLength={200} defaultValue={proveedor?.nota ?? ""} placeholder="Ej.: pedido mínimo $50.000" className="campo mt-1 py-1.5" />
      </label>
      <div className="flex items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 font-semibold">
          {guardando ? "Guardando…" : proveedor ? "Guardar" : "Agregar proveedor"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-2 py-2 underline">
          Cerrar
        </button>
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : estado.ok ? <span className="text-[#15803d]">{estado.ok}</span> : null}
      </div>
    </form>
  );
}
