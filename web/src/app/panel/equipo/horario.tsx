"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { cancelarIngreso, crearCodigoIngreso, fijarHorarioEquipo } from "@/app/panel/ingreso-acciones";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { HORAS_INGRESO, mensajeCodigoIngreso, textoHoras } from "@/lib/panel/ingreso";

export type IngresoVista = { id: number; usado: boolean; texto: string };

// Solo el dueño: que el equipo entre únicamente en el horario del local, y los
// códigos para dejar entrar a alguien fuera de hora.
export function HorarioEquipo({ comercio, activo, conHorarios, ingresos }: { comercio: string; activo: boolean; conHorarios: boolean; ingresos: IngresoVista[] }) {
  const [horas, setHoras] = useState(2);
  const [nuevo, setNuevo] = useState<{ codigo: string; horas: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const hacer = (f: () => Promise<{ error?: string; codigo?: string }>) => {
    setError(null);
    empezar(async () => {
      const r = await f().catch(() => ({ error: "Sin conexión. Probá de nuevo." }) as { error?: string; codigo?: string });
      if (r.error) setError(r.error);
      else if (r.codigo) setNuevo({ codigo: r.codigo, horas });
    });
  };
  return (
    <section className="caja h-fit p-4 sm:p-6">
      <h2 className="text-base font-bold">Horario de ingreso</h2>
      <label className="mt-2 flex items-start gap-2 text-sm">
        <input type="checkbox" checked={activo} disabled={haciendo} onChange={(e) => hacer(() => fijarHorarioEquipo(e.target.checked))} className="mt-0.5 h-4 w-4 shrink-0 accent-[#c2410c]" />
        <span>
          <b>El equipo entra solo en el horario del local</b>
          <span className="block text-xs text-marino/65">Desde una hora antes de abrir hasta una hora después de cerrar. Los días cerrados no entra. Vos entrás siempre.</span>
        </span>
      </label>
      {activo && !conHorarios ? (
        <p className="mt-3 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm">
          Todavía no cargaste el horario del local, así que por ahora entran siempre.{" "}
          <Link href="/panel/comercio" className="font-semibold underline">
            Cargarlo en Mi comercio
          </Link>
        </p>
      ) : null}
      {activo && conHorarios ? (
        <div className="mt-4 border-t border-marino/10 pt-4">
          <p className="text-sm font-semibold">Dejar entrar a alguien fuera de hora</p>
          <p className="text-xs text-marino/65">Pasale un código: sirve una sola vez, dentro de las próximas 24 horas.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <label className="flex items-center gap-2">
              Puede quedarse
              <select value={horas} onChange={(e) => setHoras(Number(e.target.value))} className="campo w-auto py-1.5">
                {HORAS_INGRESO.map((h) => (
                  <option key={h} value={h}>
                    {textoHoras(h)}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" disabled={haciendo} onClick={() => hacer(() => crearCodigoIngreso(horas))} className="boton rounded-xl px-4 py-2 font-semibold disabled:opacity-60">
              {haciendo ? "Un momento…" : "Crear código"}
            </button>
          </div>
          {nuevo ? (
            <div role="status" className="mt-3 rounded-xl border border-naranja-vivo bg-naranja/10 p-3 text-center">
              <p className="text-3xl font-black tracking-[0.25em]">{nuevo.codigo}</p>
              <p className="mt-1 text-xs">Pasáselo ahora: después no se vuelve a ver.</p>
              <BotonWhatsapp texto={mensajeCodigoIngreso(nuevo.codigo, nuevo.horas, comercio)} titulo="Mandar el código por WhatsApp" className="mt-2 rounded-xl bg-[#25d366] px-4 py-2 text-sm font-bold text-white hover:bg-[#1ebe5a]">
                Mandar por WhatsApp
              </BotonWhatsapp>
            </div>
          ) : null}
        </div>
      ) : null}
      {activo && ingresos.length ? (
        <ul className="mt-3 divide-y divide-marino/10 text-sm">
          {ingresos.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0">{i.texto}</span>
              <button type="button" disabled={haciendo} onClick={() => hacer(() => cancelarIngreso(i.id))} className="shrink-0 text-xs font-semibold text-[#a61e1e] underline disabled:opacity-60">
                {i.usado ? "Cortar" : "Borrar"}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {error ? (
        <p role="alert" className="mt-2 text-sm text-[#c92a2a]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
