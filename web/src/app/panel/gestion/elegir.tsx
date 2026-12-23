"use client";

import { useState, useTransition } from "react";
import { IconoPanel } from "@/components/panel/iconos";
import { plataExacta } from "@/lib/formato";
import type { FormatoBalanza } from "@/lib/panel/balanza";
import { PASOS_REDONDEO, redondeoDe } from "@/lib/panel/redondeo";
import type { Icono } from "@/lib/panel/secciones";
import { guardarGestion } from "./acciones";
import { FormatosBalanza } from "./formato-balanza";

type Opcion = { id: string; nombre: string; detalle: string; icono: Icono; sugerida: boolean; nueva: boolean; ojo?: string };

// Los interruptores de "Mi gestión". Nada cambia hasta tocar el botón.
export function ElegirGestion({ opciones, elegidas, rubro, redondeo, balanza }: { opciones: Opcion[]; elegidas: string[] | null; rubro: string; redondeo: number; balanza: FormatoBalanza[] }) {
  const sugeridas = opciones.filter((o) => o.sugerida).map((o) => o.id);
  const [prendidas, setPrendidas] = useState(new Set(elegidas ?? sugeridas));
  const [paso, setPaso] = useState(redondeo);
  const [formatos, setFormatos] = useState(balanza);
  const [mensaje, setMensaje] = useState<{ error?: string; ok?: string }>({});
  const [guardando, empezar] = useTransition();
  const igual = (ids: string[]) => ids.length === prendidas.size && ids.every((id) => prendidas.has(id));
  const cambiada = elegidas === null || !igual(elegidas) || (prendidas.has("redondeo") && paso !== redondeo) || (prendidas.has("balanza") && JSON.stringify(formatos) !== JSON.stringify(balanza));

  const poner = (nuevas: Set<string>) => {
    setPrendidas(nuevas);
    setMensaje({});
  };
  const cambiar = (id: string) => {
    const n = new Set(prendidas);
    if (!n.delete(id)) n.add(id);
    poner(n);
  };

  return (
    <div>
      <ul className="grid gap-3 md:grid-cols-2">
        {opciones.map((o) => {
          const si = prendidas.has(o.id);
          return (
            <li key={o.id}>
              <label className={`caja flex h-full cursor-pointer items-start gap-3 p-4 transition ${si ? "ring-2 ring-naranja-vivo/50" : ""}`}>
                <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${si ? "bg-naranja/20 text-[#c2410c]" : "bg-marino/5 text-marino/60"}`}>
                  <IconoPanel nombre={o.icono} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">
                    {o.nombre}
                    {o.nueva ? <span className="ml-2 rounded-md bg-[#c2410c] px-1.5 py-0.5 text-[10px] font-bold text-white uppercase">Nueva</span> : null}
                  </span>
                  <span className="mt-0.5 block text-sm text-marino/70">{o.detalle}</span>
                  {o.sugerida ? <span className="mt-1.5 inline-block rounded-md bg-marino/5 px-2 py-0.5 text-xs font-semibold text-marino/75">Sugerida para {rubro}</span> : null}
                  {o.ojo && !si ? <span className="mt-1.5 block text-xs font-semibold text-[#c2410c]">{o.ojo}</span> : null}
                </span>
                <input type="checkbox" role="switch" checked={si} onChange={() => cambiar(o.id)} aria-label={o.nombre} className="peer sr-only" />
                <span
                  aria-hidden
                  className={`relative mt-1 h-6 w-11 shrink-0 rounded-full transition peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#c2410c] ${si ? "bg-[#c2410c]" : "bg-marino/25"}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition ${si ? "translate-x-5" : ""}`} />
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      {prendidas.has("redondeo") ? (
        <fieldset className="caja mt-3 p-4">
          <legend className="float-left mb-2 w-full font-bold">¿De a cuánto redondeás en efectivo?</legend>
          <div className="clear-both flex flex-wrap gap-2">
            {PASOS_REDONDEO.map((p) => (
              <label key={p} className="cursor-pointer rounded-xl border border-marino/15 px-4 py-2 text-sm font-semibold has-[:checked]:border-naranja has-[:checked]:bg-naranja/10 has-[:focus-visible]:outline-2">
                <input
                  type="radio"
                  name="paso-redondeo"
                  checked={paso === p}
                  onChange={() => {
                    setPaso(p);
                    setMensaje({});
                  }}
                  className="sr-only"
                />
                De a $ {p}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-marino/70">
            Ejemplo: {plataExacta(2987.5)} se cobra <b>{plataExacta(2987.5 - redondeoDe(2987.5, paso))}</b>. Siempre baja, así que en cada venta dejás de cobrar menos de $ {paso}. Las ventas más chicas que $ {paso} no se redondean.
          </p>
        </fieldset>
      ) : null}

      {prendidas.has("balanza") ? (
        <FormatosBalanza
          formatos={formatos}
          alCambiar={(f) => {
            setFormatos(f);
            setMensaje({});
          }}
          sinPeso={!prendidas.has("peso")}
        />
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={guardando || !cambiada}
          onClick={() => empezar(async () => setMensaje(await guardarGestion([...prendidas], paso, formatos)))}
          className="boton rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
        >
          {guardando ? "Guardando…" : elegidas === null ? "Usar esta gestión" : "Guardar cambios"}
        </button>
        {igual(sugeridas) ? null : (
          <button type="button" onClick={() => poner(new Set(sugeridas))} className="rounded-xl border border-marino/20 px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Volver a lo sugerido
          </button>
        )}
        {prendidas.size < opciones.length ? (
          <button type="button" onClick={() => poner(new Set(opciones.map((o) => o.id)))} className="text-sm text-marino/70 underline">
            Prender todo
          </button>
        ) : null}
      </div>
      {mensaje.ok ? (
        <p role="status" className="mt-3 text-sm font-semibold text-[#15803d]">
          {mensaje.ok}
        </p>
      ) : null}
      {mensaje.error ? (
        <p role="alert" className="mt-3 text-sm text-[#c92a2a]">
          {mensaje.error}
        </p>
      ) : null}
    </div>
  );
}
