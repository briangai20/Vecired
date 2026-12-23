"use client";

import { useEffect, useRef, useState } from "react";
import { plata, plataExacta } from "@/lib/formato";
import { cantidadPorImporte, enChico, filtrarCantidad, importe, leerCantidad, porUnidad, redondear3, textoCantidad, UNIDADES, unidadDe } from "@/lib/panel/peso";

const RAPIDAS = [0.1, 0.25, 0.5, 1];

// Al tocar en el mostrador un producto que va por peso: cuánto pesa (lo que
// marca la balanza) o cuánta plata quiere llevar el cliente.
export function PedirPeso({
  producto,
  precio,
  lleva,
  alSumar,
  cerrar,
}: {
  producto: { nombre: string; unidad: string; stock: number | null; exacto: boolean };
  precio: number;
  lleva: number; // lo que ya está en la venta
  alSumar: (cantidad: number) => void;
  cerrar: () => void;
}) {
  const u = UNIDADES[unidadDe(producto.unidad)];
  const [peso, setPeso] = useState("");
  const [pesos, setPesos] = useState("");
  const campo = useRef<HTMLInputElement>(null);
  useEffect(() => campo.current?.focus(), []);

  const cantidad = pesos ? cantidadPorImporte(Number(pesos), precio) : leerCantidad(peso, producto.unidad);
  const vale = cantidad != null && cantidad > 0 && cantidad <= 9999;
  const falta = vale && producto.exacto && redondear3(cantidad + lleva) > (producto.stock ?? 0);
  // "235" en vez de "0,235": casi seguro son gramos (o centímetros).
  const enChica = !pesos && vale && /^\d+$/.test(peso) && cantidad >= 20 ? redondear3(cantidad / u.porUno) : null;

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-4" onClick={cerrar}>
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-peso"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") cerrar();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          if (vale) alSumar(cantidad);
        }}
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-marino shadow-2xl"
      >
        <p id="titulo-peso" className="text-lg font-bold break-words">
          {u.pregunta} {producto.nombre}
        </p>
        <p className="text-sm text-marino/70">
          {plataExacta(precio)}
          {porUnidad(producto.unidad)}
          {producto.exacto ? ` · hay ${textoCantidad(producto.stock ?? 0, producto.unidad)}` : ""}
          {lleva ? ` · ya lleva ${textoCantidad(lleva, producto.unidad)}` : ""}
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
          <label>
            {u.campo}
            <input
              ref={campo}
              value={peso}
              onChange={(e) => {
                setPeso(filtrarCantidad(e.target.value, producto.unidad, 4));
                setPesos("");
              }}
              inputMode="decimal"
              autoComplete="off"
              placeholder="0,235"
              className="campo mt-1 text-lg font-bold"
            />
          </label>
          <label>
            o cuánta plata ($)
            <input
              value={pesos}
              onChange={(e) => {
                setPesos(e.target.value.replace(/\D/g, "").slice(0, 8));
                setPeso("");
              }}
              disabled={!precio}
              inputMode="numeric"
              autoComplete="off"
              placeholder="2000"
              className="campo mt-1 text-lg font-bold disabled:opacity-50"
            />
          </label>
        </div>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {RAPIDAS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                setPeso(textoCantidad(n));
                setPesos("");
              }}
              className="rounded-lg border border-marino/20 px-2.5 py-1.5 text-xs font-semibold hover:bg-marino/5"
            >
              {n < 1 ? enChico(n, producto.unidad) : textoCantidad(n, producto.unidad)}
            </button>
          ))}
        </div>
        <p role="status" className="mt-3 min-h-12 rounded-xl bg-marino/5 px-3 py-2 text-sm">
          {vale ? (
            <>
              <b>{textoCantidad(cantidad, producto.unidad)}</b> ({enChico(cantidad, producto.unidad)}) · <b className="text-base">{plataExacta(importe(precio, cantidad))}</b>
              {pesos && importe(precio, cantidad) !== Number(pesos) ? <span className="block text-xs text-marino/60">Lo más cerca de {plata(Number(pesos))} con esa balanza.</span> : null}
              {falta ? <span className="block text-xs text-[#b45309]">En el sistema no figura tanto: la venta se registra igual.</span> : null}
            </>
          ) : (
            <span className="text-marino/60">Poné lo que marca la balanza o cuánta plata quiere llevar.</span>
          )}
        </p>
        {enChica ? (
          <button type="button" onClick={() => setPeso(textoCantidad(enChica))} className="mt-2 text-xs font-semibold text-[#c2410c] underline">
            ¿Son {peso} {u.chica}? Cambiar a {textoCantidad(enChica, producto.unidad)}
          </button>
        ) : null}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={cerrar} className="rounded-xl border border-marino/25 px-4 py-2 text-sm font-medium hover:bg-marino/5">
            Cancelar
          </button>
          <button disabled={!vale} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50">
            Sumar a la venta
          </button>
        </div>
      </form>
    </div>
  );
}
