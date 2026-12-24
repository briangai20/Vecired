"use client";

import { useState, useTransition } from "react";
import { useConCodigo } from "@/components/panel/codigo";
import { filtrarCantidad, leerCantidad, textoCantidad } from "@/lib/panel/peso";
import { revisarProducto } from "./acciones";

export type ParaRevisar = { id: number; nombre: string; codigo: string | null; exacto: boolean; stock: number | null; semaforo: "hay" | "poco" | "no" | null; unidad: string; ubicacion: string | null; visitas: number; dias: number };

const SEMAFORO = { hay: "Hay", poco: "Poco", no: "No hay" } as const;

export function ListaRevisar({ productos }: { productos: ParaRevisar[] }) {
  return (
    <ul className="divide-y divide-(--t-borde)">
      {productos.map((p) => (
        <Fila key={p.id} p={p} />
      ))}
    </ul>
  );
}

function Fila({ p }: { p: ParaRevisar }) {
  const conCodigo = useConCodigo();
  const [guardando, empezar] = useTransition();
  const [cambiando, setCambiando] = useState(false);
  const [cantidad, setCantidad] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [listo, setListo] = useState(false);

  const guardar = (cambio?: number | "hay" | "poco" | "no") =>
    empezar(async () => {
      setError(null);
      try {
        const r = await conCodigo(() => revisarProducto(p.id, cambio));
        if (r.error) setError(r.error);
        else setListo(true);
      } catch {
        setError("No pudimos guardarlo. Fijate si tenés internet y probá de nuevo.");
      }
    });
  const n = leerCantidad(cantidad, p.unidad);
  const boton = "rounded-xl border border-marino/20 px-4 py-2.5 text-sm font-semibold hover:bg-marino/5 disabled:opacity-50";

  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0 flex-1 basis-56">
        <p className="font-semibold break-words">{p.nombre}</p>
        <p className="mt-0.5 text-sm text-(--t-suave)">
          Anotado: <b className="text-(--t-texto)">{p.exacto ? textoCantidad(p.stock ?? 0, p.unidad) : SEMAFORO[p.semaforo ?? "hay"]}</b>
          {p.ubicacion ? ` · ${p.ubicacion}` : ""}
          {p.codigo ? ` · ${p.codigo}` : ""}
        </p>
        <p className={`mt-0.5 text-xs ${p.dias ? "text-(--t-suave)" : "font-semibold text-[#b42318]"}`}>
          {p.dias === 0 ? "Ya figura sin confirmar" : p.dias === 1 ? "Queda menos de 1 día" : `Quedan ${p.dias} días`}
          {p.visitas ? ` · ${p.visitas === 1 ? "1 visita" : `${p.visitas} visitas`} este mes` : ""}
        </p>
      </div>
      {listo ? (
        <p role="status" className="text-sm font-semibold text-[#15803d]">
          ✔ Confirmado
        </p>
      ) : cambiando ? (
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          {p.exacto ? (
            <form
              className="flex min-w-0 flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (n != null) guardar(n);
              }}
            >
              <input autoFocus value={cantidad} onChange={(e) => setCantidad(filtrarCantidad(e.target.value, p.unidad))} inputMode="decimal" placeholder="¿Cuánto hay?" aria-label={`Cuánto hay de ${p.nombre}`} className="campo w-32 min-w-0 flex-1" />
              <button disabled={guardando || n == null} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
                Guardar
              </button>
            </form>
          ) : (
            (["hay", "poco", "no"] as const).map((s) => (
              <button key={s} type="button" disabled={guardando} onClick={() => guardar(s)} className={boton}>
                {SEMAFORO[s]}
              </button>
            ))
          )}
          <button type="button" disabled={guardando} onClick={() => setCambiando(false)} className="px-2 py-2.5 text-sm underline">
            Volver
          </button>
        </div>
      ) : (
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
          <button type="button" disabled={guardando} onClick={() => guardar()} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Sigue igual
          </button>
          <button type="button" disabled={guardando} onClick={() => setCambiando(true)} className={boton}>
            Cambió
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="w-full text-sm text-[#b42318]">
          {error}
        </p>
      ) : null}
    </li>
  );
}
