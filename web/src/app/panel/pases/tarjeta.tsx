"use client";

import { useState, useTransition } from "react";
import { cancelarPase, despacharPedido, rechazarPedido, recibirPase } from "@/app/panel/gestion-acciones";
import { useConCodigo } from "@/components/panel/codigo";
import { sumarCantidades, textoCantidad } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";

export type PaseVista = {
  id: number;
  otra: string; // la otra sucursal
  items: { producto: number; nombre: string; cantidad: number; unidad?: string }[];
  unidades: number;
  nota: string | null;
  respuesta: string | null;
  fecha: string;
};

// Un pase que espera algo de esta sucursal:
// - "despachar": otra sucursal pidió; acá se manda (lo pedido o menos) o se rechaza.
// - "recibir": otra sucursal mandó; acá se marca como recibido (sube el stock).
// - "cancelar-pedido" / "cancelar-envio": lo que hizo esta sucursal y todavía se puede deshacer.
export function TarjetaPase({ pase, accion, stock }: { pase: PaseVista; accion: "despachar" | "recibir" | "cancelar-pedido" | "cancelar-envio"; stock?: Record<number, number | null> }) {
  const [cantidades, setCantidades] = useState<Record<number, number>>(() => Object.fromEntries(pase.items.map((i) => [i.producto, Math.min(i.cantidad, stock?.[i.producto] ?? i.cantidad)])));
  const [respuesta, setRespuesta] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const hacer = (f: () => Promise<{ error?: string }>) => {
    setError(null);
    empezar(async () => {
      const r = await conCodigo(f);
      if (r.error) setError(r.error);
    });
  };
  const aMandar = pase.items.map((i) => ({ producto: i.producto, cantidad: cantidades[i.producto] ?? 0, unidad: i.unidad })).filter((i) => i.cantidad > 0);
  const total = aMandar.length;
  const falta = pase.items.find((i) => stock?.[i.producto] != null && (cantidades[i.producto] ?? 0) > (stock[i.producto] ?? 0));

  return (
    <li className="rounded-xl border border-(--t-borde) p-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <b className="min-w-0 break-words">
          {accion === "despachar" ? `${pase.otra} te pide` : accion === "recibir" ? `${pase.otra} te mandó` : accion === "cancelar-pedido" ? `Le pediste a ${pase.otra}` : `Le mandaste a ${pase.otra}`}
        </b>
        <span className="text-xs text-(--t-tenue)">{pase.fecha}</span>
      </div>
      {pase.nota ? <p className="mt-0.5 text-xs text-(--t-suave)">“{pase.nota}”</p> : null}
      {pase.respuesta ? <p className="mt-0.5 text-xs text-(--t-suave)">Respuesta: “{pase.respuesta}”</p> : null}

      <ul className="mt-2 space-y-1">
        {pase.items.map((i) => (
          <li key={i.producto} className="flex items-center justify-between gap-2">
            <span className="min-w-0 break-words">
              {i.nombre}
              {accion === "despachar" && stock ? (
                <span className={`block text-xs ${stock[i.producto] != null && (stock[i.producto] ?? 0) < i.cantidad ? "font-semibold text-[#b42318]" : "text-(--t-tenue)"}`}>
                  pidió {textoCantidad(i.cantidad, i.unidad)} · {stock[i.producto] == null ? "sin cantidad exacta" : `hay ${textoCantidad(stock[i.producto] ?? 0, i.unidad)}`}
                </span>
              ) : null}
            </span>
            {accion === "despachar" ? (
              <CampoCantidad
                valor={cantidades[i.producto] ?? 0}
                alCambiar={(n) => setCantidades((c) => ({ ...c, [i.producto]: n }))}
                unidad={i.unidad}
                cero
                vacio
                aria-label={`Cuántos de ${i.nombre} mandás`}
                className="campo w-16 text-center"
              />
            ) : (
              <b className="shrink-0">{textoCantidad(i.cantidad, i.unidad)}</b>
            )}
          </li>
        ))}
      </ul>

      {accion === "despachar" ? (
        <>
          <input value={respuesta} onChange={(e) => setRespuesta(e.target.value)} maxLength={200} placeholder="Respuesta (opcional): ej. va mañana con el flete" aria-label="Respuesta" className="campo mt-2" />
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={haciendo}
              onClick={() => (falta ? setError(`No hay tanto de ${falta.nombre}. Mandá menos o rechazá.`) : hacer(() => despacharPedido(pase.id, aMandar, respuesta)))}
              className="boton rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-70"
            >
              {haciendo ? "Un momento…" : total ? `Enviar ${sumarCantidades(aMandar)}` : "Enviar"}
            </button>
            <button type="button" disabled={haciendo} onClick={() => hacer(() => rechazarPedido(pase.id, respuesta))} className="rounded-xl border border-(--t-borde) px-3 py-1.5 text-sm font-semibold hover:bg-(--t-capa-2)">
              Rechazar
            </button>
          </div>
        </>
      ) : (
        <div className="mt-2">
          <button
            type="button"
            disabled={haciendo}
            onClick={() => hacer(() => (accion === "recibir" ? recibirPase(pase.id) : cancelarPase(pase.id)))}
            className={accion === "recibir" ? "boton rounded-xl px-3 py-1.5 text-sm font-semibold disabled:opacity-70" : "rounded-xl border border-(--t-borde) px-3 py-1.5 text-sm font-semibold hover:bg-(--t-capa-2)"}
          >
            {haciendo ? "Un momento…" : accion === "recibir" ? `Ya llegó: sumar ${sumarCantidades(pase.items)} al stock` : accion === "cancelar-pedido" ? "Cancelar el pedido" : "Cancelar el envío (vuelve al stock)"}
          </button>
        </div>
      )}
      {error ? <p className="mt-2 text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </li>
  );
}
