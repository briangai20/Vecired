"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { DIAS, frecuencia, MOMENTOS, NOMBRE_ROL_TAREA, SUGERIDAS, type Momento, type RolTarea, type TareaFija } from "@/lib/panel/gestion";
import { borrarTarea, guardarTarea, sumarSugeridas, tildarTarea } from "../gestion-acciones";

export type TareaHoy = TareaFija & { hecha: { quien: string | null; hora: string } | null };

// Lista de hoy: cada uno tilda lo que termina y queda anotado quién lo hizo.
export function ListaHoy({ tareas, dia }: { tareas: TareaHoy[]; dia: string }) {
  const [, empezar] = useTransition();
  const [error, setError] = useState("");
  const [vista, tildar] = useOptimistic(tareas, (ts, { id, hecha }: { id: number; hecha: boolean }) =>
    ts.map((t) => (t.id === id ? { ...t, hecha: hecha ? { quien: "Vos", hora: "ahora" } : null } : t)),
  );
  const hechas = vista.filter((t) => t.hecha).length;
  const porc = vista.length ? Math.round((hechas / vista.length) * 100) : 0;

  function cambiar(t: TareaHoy) {
    setError("");
    empezar(async () => {
      tildar({ id: t.id, hecha: !t.hecha });
      const r = await tildarTarea(t.id, dia, !t.hecha);
      if (r.error) setError(r.error);
    });
  }

  return (
    <div>
      <div className="flex items-center gap-3">
        <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-marino/10">
          <div className="h-full rounded-full bg-[#15803d] transition-all" style={{ width: `${porc}%` }} />
        </div>
        <span className="text-sm font-semibold">
          {hechas} de {vista.length}
        </span>
      </div>
      {error ? <p className="mt-2 text-sm text-[#c92a2a]">{error}</p> : null}
      {(Object.keys(MOMENTOS) as Momento[]).map((m) => {
        const xs = vista.filter((t) => t.momento === m);
        if (!xs.length) return null;
        return (
          <div key={m} className="mt-4">
            <p className="text-xs font-semibold tracking-wide text-marino/55 uppercase">{MOMENTOS[m]}</p>
            <ul className="mt-1 space-y-1">
              {xs.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => cambiar(t)}
                    aria-pressed={!!t.hecha}
                    className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${t.hecha ? "border-[#15803d]/30 bg-[#15803d]/8" : "border-marino/10 hover:bg-marino/5"}`}
                  >
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-md border-2 text-sm font-black ${t.hecha ? "border-[#15803d] bg-[#15803d] text-white" : "border-marino/30"}`}>
                      {t.hecha ? "✓" : ""}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-sm font-semibold ${t.hecha ? "text-marino/55 line-through" : ""}`}>{t.texto}</span>
                      <span className="block text-xs text-marino/55">
                        {t.hecha ? `Hecha${t.hecha.quien ? ` por ${t.hecha.quien}` : ""} · ${t.hecha.hora}` : t.rol ? `Le toca: ${NOMBRE_ROL_TAREA[t.rol]}` : "A cualquiera"}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

// Alta o cambio de una tarea que se repite.
export function FormTarea({ tarea, textoBoton, chico }: { tarea?: TareaFija; textoBoton: string; chico?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [estado, accion, guardando] = useActionState(guardarTarea, {});
  const [porMes, setPorMes] = useState(!!tarea?.dia_mes);
  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={chico ? "rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5" : "boton rounded-xl px-4 py-2.5 text-sm font-semibold"}
      >
        {textoBoton}
      </button>
    );
  }
  const dias = tarea?.dias ?? [1, 2, 3, 4, 5, 6];
  return (
    <form key={tarea ? "editar" : (estado.ok ?? "nueva")} action={accion} className="mt-2 w-full space-y-2 rounded-xl border border-marino/10 bg-marino/[0.03] p-3 text-xs">
      {tarea ? <input type="hidden" name="id" value={tarea.id} /> : null}
      <label className="block">
        Qué hay que hacer
        <input name="texto" required maxLength={90} defaultValue={tarea?.texto} placeholder="Ej.: limpiar la heladera de bebidas" className="campo mt-1 py-1.5" autoFocus />
      </label>
      <div className="grid gap-2 sm:grid-cols-2">
        <label>
          Cuándo en el día
          <select name="momento" defaultValue={tarea?.momento ?? "abrir"} className="campo mt-1 py-1.5">
            {(Object.keys(MOMENTOS) as Momento[]).map((m) => (
              <option key={m} value={m}>
                {MOMENTOS[m]}
              </option>
            ))}
          </select>
        </label>
        <label>
          A quién le toca
          <select name="rol" defaultValue={tarea?.rol ?? ""} className="campo mt-1 py-1.5">
            <option value="">A cualquiera</option>
            {(Object.keys(NOMBRE_ROL_TAREA) as RolTarea[]).map((r) => (
              <option key={r} value={r}>
                {NOMBRE_ROL_TAREA[r]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="flex gap-3">
        <label className="flex items-center gap-1">
          <input type="radio" name="frecuencia" value="semana" checked={!porMes} onChange={() => setPorMes(false)} /> Algunos días de la semana
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" name="frecuencia" value="mes" checked={porMes} onChange={() => setPorMes(true)} /> Una vez por mes
        </label>
      </div>
      {porMes ? (
        <label className="block">
          Qué día del mes
          <input name="dia_mes" type="number" min={1} max={31} defaultValue={tarea?.dia_mes ?? 1} className="campo mt-1 w-24 py-1.5" />
        </label>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <label key={d} className="flex items-center gap-1 rounded-lg border border-marino/15 bg-white px-2 py-1">
              <input type="checkbox" name="dias" value={d} defaultChecked={dias.includes(d)} />
              {DIAS[d].slice(0, 3)}
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 font-semibold">
          {guardando ? "Guardando…" : "Guardar tarea"}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="px-2 py-2 underline">
          Cerrar
        </button>
        {tarea ? (
          <button formAction={borrarTarea} formNoValidate className="ml-auto rounded-lg px-3 py-2 text-[#c92a2a] hover:bg-[#c92a2a]/10">
            Borrar
          </button>
        ) : null}
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : estado.ok ? <span className="text-[#15803d]">{estado.ok}</span> : null}
      </div>
    </form>
  );
}

// Elegir tareas sugeridas para empezar.
export function Sugeridas({ yaCargadas }: { yaCargadas: string[] }) {
  const ya = new Set(yaCargadas.map((t) => t.toLowerCase()));
  const disponibles = SUGERIDAS.filter((s) => !ya.has(s.texto.toLowerCase()));
  const [abierto, setAbierto] = useState(false);
  const [elegidas, setElegidas] = useState<Set<number>>(() => new Set(disponibles.map((_, i) => i)));
  const [aviso, setAviso] = useState("");
  const [guardando, empezar] = useTransition();
  if (!disponibles.length) return null;
  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
        Tareas sugeridas
      </button>
    );
  }
  return (
    <div className="caja w-full p-4">
      <p className="text-sm font-bold">Tareas sugeridas para cualquier comercio</p>
      <p className="text-xs text-marino/60">Destildá las que no te sirven. Después las podés cambiar.</p>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {disponibles.map((s, i) => (
          <li key={s.texto}>
            <label className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-marino/5">
              <input
                type="checkbox"
                className="mt-1"
                checked={elegidas.has(i)}
                onChange={() =>
                  setElegidas((e) => {
                    const n = new Set(e);
                    if (n.has(i)) n.delete(i);
                    else n.add(i);
                    return n;
                  })
                }
              />
              <span>
                {s.texto}
                <span className="block text-xs text-marino/55">
                  {MOMENTOS[s.momento]} · {frecuencia({ dias: s.dias ?? null, dia_mes: s.dia_mes ?? null })}
                  {s.rol ? ` · ${NOMBRE_ROL_TAREA[s.rol]}` : ""}
                </span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          disabled={guardando || !elegidas.size}
          onClick={() =>
            empezar(async () => {
              const r = await sumarSugeridas(disponibles.filter((_, i) => elegidas.has(i)));
              if (r.error) setAviso(r.error);
              else setAbierto(false);
            })
          }
          className="boton rounded-xl px-4 py-2 text-sm font-semibold"
        >
          {guardando ? "Sumando…" : `Sumar ${elegidas.size}`}
        </button>
        <button type="button" onClick={() => setAbierto(false)} className="text-sm underline">
          Cancelar
        </button>
        {aviso ? <span className="text-sm text-[#c92a2a]">{aviso}</span> : null}
      </div>
    </div>
  );
}
