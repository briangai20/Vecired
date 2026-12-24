"use client";

import { useActionState, useState } from "react";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { cobrarCliente, guardarCliente } from "../gestion-acciones";

type Cliente = { id: number; nombre: string; telefono: string | null; documento: string | null; limite: number | null; nota: string | null };

// Alta o cambio de un cliente.
export function FormCliente({ cliente, textoBoton }: { cliente?: Cliente; textoBoton: string }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, guardando] = useActionState(guardarCliente, {});
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={cliente ? "rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5" : "boton rounded-xl px-4 py-2.5 text-sm font-semibold"}
      >
        {textoBoton}
      </button>
    );
  }
  return (
    <form key={cliente ? "editar" : (estado.ok ?? "nuevo")} action={accion} className="mt-2 w-full space-y-2 rounded-xl border border-marino/10 bg-marino/[0.03] p-3 text-xs">
      {cliente ? <input type="hidden" name="id" value={cliente.id} /> : null}
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="sm:col-span-2">
          Nombre
          <input name="nombre" required maxLength={80} defaultValue={cliente?.nombre} className="campo mt-1 py-1.5" autoFocus />
        </label>
        <label>
          WhatsApp
          <input name="telefono" maxLength={30} inputMode="tel" defaultValue={cliente?.telefono ?? ""} className="campo mt-1 py-1.5" />
        </label>
        <label>
          DNI o CUIT (opcional)
          <input name="documento" maxLength={13} inputMode="numeric" defaultValue={cliente?.documento ?? ""} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Límite de cuenta corriente (vacío = sin límite)
          <input name="limite" type="number" min={0} step={100} defaultValue={cliente?.limite ?? ""} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Nota (opcional)
          <input name="nota" maxLength={200} defaultValue={cliente?.nota ?? ""} className="campo mt-1 py-1.5" />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 font-semibold">
          {guardando ? "Guardando…" : cliente ? "Guardar" : "Agregar cliente"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-2 py-2 underline">
          Cerrar
        </button>
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : estado.ok ? <span className="text-[#15803d]">{estado.ok}</span> : null}
      </div>
    </form>
  );
}

// Registrar lo que paga un cliente (todo o una parte).
export function FormCobro({ cliente, saldo }: { cliente: number; saldo: number }) {
  const [estado, accion, guardando] = useActionState(cobrarCliente, {});
  return (
    <form key={estado.ok ?? "cobro"} action={accion} className="space-y-2 rounded-xl bg-marino/[0.04] p-3 text-xs">
      <p className="text-sm font-bold">Registrar un pago</p>
      <input type="hidden" name="cliente" value={cliente} />
      <div className="grid grid-cols-2 gap-2">
        <label>
          Monto
          <input name="monto" type="number" min={1} step="0.01" required defaultValue={saldo > 0 ? saldo : ""} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Cómo pagó
          <select name="medio" className="campo mt-1 py-1.5">
            {MEDIOS_PARA_ELEGIR.map((m) => (
              <option key={m.v} value={m.v}>
                {m.t}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2">
          Nota (opcional)
          <input name="nota" maxLength={120} className="campo mt-1 py-1.5" />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 font-semibold">
          {guardando ? "Guardando…" : "Registrar pago"}
        </button>
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : estado.ok ? <span className="text-[#15803d]">{estado.ok}</span> : null}
      </div>
    </form>
  );
}
