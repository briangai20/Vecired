"use client";

import { useActionState } from "react";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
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
      <fieldset className="text-sm">
        <legend>¿Cómo le avisás?</legend>
        <div className="mt-1 flex flex-wrap gap-2">
          {[
            { v: "whatsapp", t: "WhatsApp" },
            { v: "mail", t: "Mail" },
          ].map((o) => (
            <label key={o.v} className="flex cursor-pointer items-center gap-2 rounded-xl border border-marino/15 px-3 py-2 has-[:checked]:border-naranja has-[:checked]:bg-naranja/10">
              <input type="radio" name="avisar" value={o.v} defaultChecked={o.v === "whatsapp"} className="accent-[#d9480f]" />
              {o.t}
            </label>
          ))}
        </div>
      </fieldset>
      <button disabled={enviando} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
        {enviando ? "Sumando…" : "Sumar al equipo"}
      </button>
      {estado.error ? (
        <p role="alert" className="rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {estado.error}
        </p>
      ) : estado.ok ? (
        <div role="status" className="rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          <p>{estado.ok}</p>
          {estado.whatsapp ? (
            <BotonWhatsapp texto={estado.whatsapp} titulo="Mandar la invitación por WhatsApp" className="mt-2 rounded-xl bg-[#25d366] px-4 py-2 font-bold text-white hover:bg-[#1ebe5a]">
              Mandar por WhatsApp
            </BotonWhatsapp>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}
