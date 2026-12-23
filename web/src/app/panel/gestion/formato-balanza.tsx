"use client";

import { useState } from "react";
import { BotonLector } from "@/components/gestion/lector-codigo";
import { esDeBalanza, lecturasPosibles, MAX_FORMATOS, textoValor, type FormatoBalanza } from "@/lib/panel/balanza";

const NOMBRE_VALOR = { peso: "el peso", pesos: "el importe sin centavos", centavos: "el importe con centavos" };

// Cada balanza arma el código de sus etiquetas a su manera. En vez de preguntar
// cuántos números tiene cada parte, se lee una etiqueta y se elige la lectura
// que coincide con lo que está impreso.
export function FormatosBalanza({ formatos, alCambiar, sinPeso }: { formatos: FormatoBalanza[]; alCambiar: (f: FormatoBalanza[]) => void; sinPeso: boolean }) {
  const [codigo, setCodigo] = useState("");
  const leido = codigo.replace(/\s/g, "");
  const posibles = lecturasPosibles(leido);
  const completo = leido.length >= 13;

  function elegir(f: FormatoBalanza) {
    alCambiar([...formatos.filter((x) => x.prefijo !== f.prefijo), f].slice(-MAX_FORMATOS));
    setCodigo("");
  }

  return (
    <fieldset className="caja mt-3 min-w-0 p-4">
      <legend className="float-left mb-1 w-full font-bold">¿Cómo son las etiquetas de tu balanza?</legend>
      <div className="clear-both">
        {formatos.length ? (
          <ul className="mb-3 space-y-1.5 text-sm">
            {formatos.map((f) => (
              <li key={f.prefijo} className="flex items-center justify-between gap-3 rounded-xl bg-[#15803d]/10 px-3 py-2">
                <span className="min-w-0">
                  ✓ Las que empiezan con <b>{f.prefijo}</b>: {f.producto} números del producto y después {NOMBRE_VALOR[f.valor]}.
                </span>
                <button type="button" onClick={() => alCambiar(formatos.filter((x) => x.prefijo !== f.prefijo))} aria-label={`Sacar las etiquetas que empiezan con ${f.prefijo}`} className="shrink-0 text-xs font-semibold underline">
                  Sacar
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mb-3 text-sm text-[#b45309]">
            <b>Falta este paso:</b> pesá algo, imprimí la etiqueta y leela acá. Hasta entonces, el mostrador no la reconoce.
          </p>
        )}
        <label htmlFor="etiqueta-balanza" className="text-sm font-semibold">
          {formatos.length ? "¿Hay otra que no reconoce? Leela acá" : "Leé una etiqueta de tu balanza"}
        </label>
        <div className="mt-1 flex gap-2">
          <input
            id="etiqueta-balanza"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/[^\d\s]/g, "").slice(0, 20))}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault();
            }}
            inputMode="numeric"
            autoComplete="off"
            placeholder="Los 13 números del código"
            className="campo min-w-0 flex-1 sm:max-w-xs"
          />
          <BotonLector
            unaVez
            textoSiempre
            etiqueta="Leer la etiqueta de la balanza con la cámara"
            className="flex shrink-0 items-center gap-1.5 rounded-xl border border-marino/20 px-3 text-sm font-semibold hover:bg-marino/5"
            onCodigo={(c) => {
              setCodigo(c.replace(/\D/g, ""));
              return c;
            }}
          />
        </div>
        <div aria-live="polite">
          {completo && !esDeBalanza(leido) ? (
            <p className="mt-2 text-sm text-[#c92a2a]">
              {leido.startsWith("2") ? "Algún número no coincide: leela de nuevo." : "Ese código no es de una balanza: los de las balanzas empiezan con 2."}
            </p>
          ) : null}
          {posibles.length ? (
            <div className="mt-3">
              <p className="text-sm font-semibold">¿Cuál coincide con lo que dice la etiqueta?</p>
              <p className="text-xs text-marino/65">Fijate el número de producto (PLU) y el peso o el importe.</p>
              <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {posibles.map(({ formato, lectura }) => (
                  <button
                    key={`${formato.producto}${formato.valor}`}
                    type="button"
                    onClick={() => elegir(formato)}
                    className="rounded-xl border border-marino/20 bg-white px-3 py-2 text-left text-sm hover:border-naranja hover:bg-naranja/10"
                  >
                    Producto <b>{lectura.producto}</b> · <b>{textoValor(lectura)}</b>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-sm text-marino/70">
          En cada producto, poné en <b>Código</b> el mismo número que tiene en la balanza (el PLU). Y mantené los precios iguales en los dos lados.
        </p>
        {sinPeso ? <p className="mt-1 text-sm font-semibold text-[#c2410c]">Para los productos por kilo, prendé también “Venta por peso o a granel”.</p> : null}
      </div>
    </fieldset>
  );
}
