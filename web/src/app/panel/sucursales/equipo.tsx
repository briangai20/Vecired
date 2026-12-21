"use client";

import { useState, useTransition } from "react";
import { fijarEquipo, liberarEquipo } from "./acciones";

// Fijar esta compu o este celular a la sucursal actual: desde acá no se puede
// cambiar de local, y lo de las otras sucursales solo se pide (Pases). Para
// liberarlo hace falta el código del dueño.
export function EquipoFijo({ local, fijo, esDueno }: { local: string; fijo: boolean; esDueno: boolean }) {
  const [codigo, setCodigo] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const hacer = (f: () => Promise<{ error?: string }>) => {
    setError(null);
    empezar(async () => {
      const r = await f();
      if (r.error) setError(r.error);
      else {
        setAbierto(false);
        setCodigo("");
      }
    });
  };

  return (
    <section className="caja mb-4 p-4 sm:p-5">
      <h2 className="font-bold">{fijo ? `📌 Este equipo es de ${local}` : "Este equipo"}</h2>
      <p className="mt-1 text-sm text-(--t-suave)">
        {fijo ? (
          <>
            Desde esta compu o celular solo se trabaja con <b>{local}</b>: su stock, su caja y sus ventas. Si necesitan algo de otra sucursal, se lo piden en <b>Pases</b> y lo mandan desde allá.
          </>
        ) : (
          <>
            Fijá la compu o el celular de cada sucursal: así nadie puede cambiar de local desde ahí ni tocar el stock de otra sucursal. Para liberarlo vas a necesitar tu código de dueño. En tu propio celular podés dejarlo sin fijar para ver todas.
          </>
        )}
      </p>
      {fijo ? (
        abierto ? (
          <form
            className="mt-3 flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              hacer(() => liberarEquipo(codigo));
            }}
          >
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 8))}
              inputMode="numeric"
              type="password"
              autoComplete="off"
              autoFocus
              placeholder="Código del dueño"
              aria-label="Código del dueño"
              className="campo w-40"
            />
            <button disabled={haciendo} className="boton rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-70">
              {haciendo ? "Revisando…" : "Liberar el equipo"}
            </button>
            <button type="button" onClick={() => setAbierto(false)} className="rounded-xl px-3 py-1.5 text-sm font-semibold text-(--t-suave)">
              Volver
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setAbierto(true)} className="mt-3 rounded-xl border border-(--t-borde) px-3 py-1.5 text-sm font-semibold hover:bg-(--t-capa-2)">
            Liberar el equipo (código del dueño)
          </button>
        )
      ) : esDueno ? (
        <button type="button" disabled={haciendo} onClick={() => hacer(fijarEquipo)} className="boton mt-3 rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-70">
          {haciendo ? "Fijando…" : `Fijar este equipo a ${local}`}
        </button>
      ) : null}
      {error ? <p className="mt-2 text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </section>
  );
}
