"use client";

import { useActionState } from "react";
import { invitar, type EstadoEquipo } from "./acciones";
import { CamposPermisos } from "./campos-permisos";

export function FormInvitar() {
  const [estado, accion, enviando] = useActionState<EstadoEquipo, FormData>(invitar, {});
  return (
    <form action={accion} className="space-y-3">
      <label className="block text-sm">
        Mail de la persona
        <input name="email" type="email" required autoComplete="off" placeholder="nombre@gmail.com" className="campo mt-1" />
      </label>
      <CamposPermisos />
      <button disabled={enviando} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
        {enviando ? "Sumando…" : "Sumar al equipo"}
      </button>
      {estado.error ? (
        <p role="alert" className="rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {estado.error}
        </p>
      ) : estado.ok ? (
        <p role="status" className="rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          {estado.ok}
        </p>
      ) : null}
    </form>
  );
}
