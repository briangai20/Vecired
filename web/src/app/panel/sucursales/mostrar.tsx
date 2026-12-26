"use client";

import { useState, useTransition } from "react";
import { guardarMostrar } from "./acciones";

export type LocalMostrar = { id: number; nombre: string; direccion: string; mostrar: boolean; revision: string | null; rechazado: boolean };

// El dueño elige qué locales se muestran entre sí en su página de VeciRed
// ("También estamos en"). Los que no tilda no aparecen en ningún lado.
export function MostrarSucursales({ locales }: { locales: LocalMostrar[] }) {
  const [elegidos, setElegidos] = useState(() => locales.filter((l) => l.mostrar && !l.rechazado).map((l) => l.id));
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  const [guardando, empezar] = useTransition();
  const cambiar = (id: number, si: boolean) => {
    setAviso(null);
    setElegidos((x) => (si ? [...x, id] : x.filter((y) => y !== id)));
  };

  function guardar() {
    if (elegidos.length === 1) return setAviso({ texto: "Tildá al menos dos locales para que se muestren entre sí, o ninguno para no mostrarlos.", error: true });
    setAviso(null);
    empezar(async () => {
      const r = await guardarMostrar(elegidos);
      setAviso(r.error ? { texto: r.error, error: true } : { texto: elegidos.length ? "✔ Listo: esos locales se muestran entre sí en VeciRed." : "✔ Listo: tus locales no se muestran juntos." });
    });
  }

  return (
    <section className="caja mt-4 p-4 sm:p-5">
      <h2 className="text-lg font-black">Mostrar tus sucursales en VeciRed</h2>
      <p className="mt-1 text-sm text-(--t-suave)">
        En la página de cada local que tildes aparece “También estamos en”, con los otros que tildaste. Si tenés un negocio distinto y no querés que se sepa que es tuyo, dejalo sin tildar.
      </p>
      <ul className="mt-3 space-y-2">
        {locales.map((l) => (
          <li key={l.id}>
            <label className={`flex items-start gap-3 rounded-xl border border-(--t-borde) px-3 py-2.5 text-sm ${l.rechazado ? "opacity-60" : "cursor-pointer"}`}>
              <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-naranja" checked={elegidos.includes(l.id)} disabled={guardando || l.rechazado} onChange={(e) => cambiar(l.id, e.target.checked)} />
              <span className="min-w-0 break-words">
                <b>{l.nombre}</b>
                <span className="block text-xs text-(--t-suave)">{l.direccion}</span>
                {l.revision ? <span className="block text-xs text-(--t-suave)">{l.revision}. Se muestra recién cuando esté publicado.</span> : null}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button type="button" onClick={guardar} disabled={guardando} className="boton mt-3 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-60">
        {guardando ? "Guardando…" : "Guardar"}
      </button>
      {aviso ? (
        <p role="status" className={`mt-2 text-sm ${aviso.error ? "text-[#b42318]" : "text-[#15803d]"}`}>
          {aviso.texto}
        </p>
      ) : null}
    </section>
  );
}
