"use client";

import { useActionState, useState } from "react";
import { ACCIONES_CODIGO, type AccionCodigo } from "@/lib/panel/codigos";
import { fijarCodigo, fijarExigir } from "../codigos-acciones";

// Crear, cambiar o borrar el código del dueño o el del encargado.
export function FormCodigo({ rol, tiene }: { rol: "dueno" | "encargado"; tiene: boolean }) {
  const [estado, accion, guardando] = useActionState(fijarCodigo, {});
  const [abierto, setAbierto] = useState(!tiene);
  const quien = rol === "dueno" ? "del dueño" : "del encargado o vendedor";
  return (
    <div className="rounded-2xl border border-marino/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-bold">Código {quien}</p>
          <p className="text-xs text-marino/60">
            {tiene ? "✓ Ya está creado. Nadie puede verlo: si te lo olvidás, creá uno nuevo." : "Todavía no está creado."}
          </p>
        </div>
        {tiene && !abierto ? (
          <button type="button" onClick={() => setAbierto(true)} className="rounded-xl border border-marino/20 px-3 py-1.5 text-sm font-semibold hover:bg-marino/5">
            Cambiar
          </button>
        ) : null}
      </div>
      {abierto ? (
        <form key={estado.ok ?? "f"} action={accion} className="mt-3 flex flex-wrap items-end gap-2 text-sm">
          <input type="hidden" name="rol" value={rol} />
          <label>
            Código nuevo
            <input name="codigo" type="password" inputMode="numeric" autoComplete="new-password" minLength={4} maxLength={8} pattern="\d{4,8}" required placeholder="4 a 8 números" className="campo mt-1 w-36 py-1.5" />
          </label>
          <label>
            Repetilo
            <input name="repetido" type="password" inputMode="numeric" autoComplete="new-password" minLength={4} maxLength={8} pattern="\d{4,8}" required className="campo mt-1 w-36 py-1.5" />
          </label>
          <button disabled={guardando} className="boton rounded-xl px-4 py-2 font-semibold">
            {guardando ? "Guardando…" : "Guardar código"}
          </button>
          {tiene ? (
            <button type="button" onClick={() => setAbierto(false)} className="py-2 text-xs underline">
              Cancelar
            </button>
          ) : null}
        </form>
      ) : null}
      {tiene ? (
        <form action={accion} onSubmit={(e) => !confirm(`¿Borrar el código ${quien}?`) && e.preventDefault()} className="mt-2">
          <input type="hidden" name="rol" value={rol} />
          <input type="hidden" name="borrar" value="1" />
          <button className="text-xs text-[#a61e1e] underline">Borrar este código</button>
        </form>
      ) : null}
      {estado.ok ? <p className="mt-2 text-sm font-semibold text-[#15803d]">{estado.ok}</p> : null}
      {estado.error ? (
        <p role="alert" className="mt-2 text-sm text-[#c92a2a]">
          {estado.error}
        </p>
      ) : null}
    </div>
  );
}

// Qué acciones piden código. Se guarda solo al tocar "Guardar cambios".
export function FormExigir({ exigir }: { exigir: AccionCodigo[] }) {
  const [estado, accion, guardando] = useActionState(fijarExigir, {});
  const [elegidas, setElegidas] = useState(new Set(exigir));
  const cambiado = elegidas.size !== exigir.length || exigir.some((x) => !elegidas.has(x));
  return (
    <form action={accion} className="mt-3">
      <ul className="grid gap-2 sm:grid-cols-2">
        {ACCIONES_CODIGO.map((a) => (
          <li key={a.v}>
            <label className="flex items-start gap-2 rounded-xl border border-marino/10 p-2.5 text-sm has-[:checked]:border-naranja-vivo has-[:checked]:bg-naranja/8">
              <input
                type="checkbox"
                name="exigir"
                value={a.v}
                checked={elegidas.has(a.v)}
                onChange={(e) =>
                  setElegidas((s) => {
                    const n = new Set(s);
                    if (e.target.checked) n.add(a.v);
                    else n.delete(a.v);
                    return n;
                  })
                }
                className="mt-0.5 h-4 w-4 accent-[#c2410c]"
              />
              <span>
                <span className="font-semibold">{a.t}</span>
                {a.detalle ? <span className="block text-xs text-marino/60">{a.detalle}</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button disabled={guardando || !cambiado} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">
          {guardando ? "Guardando…" : "Guardar cambios"}
        </button>
        {cambiado ? (
          <button type="button" onClick={() => setElegidas(new Set(exigir))} className="text-xs underline">
            Descartar
          </button>
        ) : null}
        {estado.ok && !cambiado ? <span className="text-sm font-semibold text-[#15803d]">{estado.ok}</span> : null}
        {estado.error ? <span className="text-sm text-[#c92a2a]">{estado.error}</span> : null}
      </div>
    </form>
  );
}
