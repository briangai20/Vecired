"use client";

import { useState } from "react";
import { BotonEnviar } from "@/components/boton-enviar";

// "Cancelar reserva" pide confirmar antes: en el celular es fácil tocarlo sin
// querer y no se puede deshacer.
export function CancelarReserva({ accion, reservas, esPedido }: { accion: (d: FormData) => Promise<void>; reservas: number[]; esPedido: boolean }) {
  const [seguro, setSeguro] = useState(false);
  const que = esPedido ? "el pedido" : "la reserva";
  if (!seguro)
    return (
      <div className="mt-3 text-right">
        <button type="button" onClick={() => setSeguro(true)} className="text-xs text-white/70 underline hover:text-white">
          {esPedido ? "Cancelar el pedido" : "Cancelar reserva"}
        </button>
      </div>
    );
  return (
    <form action={accion} role="alert" className="mt-3 rounded-xl border border-white/25 p-3 text-xs">
      {reservas.map((id) => (
        <input key={id} type="hidden" name="reserva" value={id} />
      ))}
      <p className="font-semibold">¿Cancelar {que}?</p>
      <p className="mt-1 text-white/80">El comercio deja de guardártelo. Si después lo querés, tenés que reservarlo de nuevo.</p>
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={() => setSeguro(false)} className="rounded-lg border border-white/40 px-3 py-1.5 font-semibold hover:bg-white/10">
          No, dejarla
        </button>
        <BotonEnviar enviando="Cancelando…" className="rounded-lg bg-[#c92a2a] px-3 py-1.5 font-semibold text-white hover:bg-[#a61e1e]">
          Sí, cancelar
        </BotonEnviar>
      </div>
    </form>
  );
}
