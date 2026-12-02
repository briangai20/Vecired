"use client";

import { useActionState, useState } from "react";
import { plata } from "@/lib/formato";
import { MEDIOS } from "@/lib/panel/gestion";
import { cerrarCaja, movimientoCaja } from "../gestion-acciones";

// Anotar un gasto, un retiro o un ingreso de plata a la caja.
export function FormMovimiento() {
  const [estado, accion, guardando] = useActionState(movimientoCaja, {});
  return (
    <form key={estado.ok ?? "mov"} action={accion} className="space-y-2 text-xs">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo">
        {(
          [
            ["gasto", "Gasto"],
            ["retiro", "Retiro"],
            ["ingreso", "Ingreso"],
          ] as const
        ).map(([v, t], i) => (
          <label key={v} className="flex items-center gap-1 rounded-lg border border-marino/15 px-2.5 py-1.5 has-[:checked]:border-naranja-vivo has-[:checked]:bg-naranja/20">
            <input type="radio" name="tipo" value={v} defaultChecked={i === 0} className="sr-only" />
            {t}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label>
          Monto
          <input name="monto" type="number" min={1} step="0.01" required className="campo mt-1 py-1.5" />
        </label>
        <label>
          De dónde
          <select name="medio" className="campo mt-1 py-1.5">
            {MEDIOS.map((m) => (
              <option key={m.v} value={m.v}>
                {m.t}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2">
          Qué fue
          <input name="concepto" required maxLength={120} placeholder="Ej.: artículos de limpieza, retiro del dueño, cambio" className="campo mt-1 py-1.5" />
        </label>
      </div>
      <div className="flex items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 font-semibold">
          {guardando ? "Guardando…" : "Anotar"}
        </button>
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : estado.ok ? <span className="text-[#15803d]">{estado.ok}</span> : null}
      </div>
    </form>
  );
}

// Cierre de caja: cuánto efectivo debería haber, cuánto se contó y la diferencia.
export function FormCierre({ desde, efectivoTurno, fondo, total, detalle }: { desde: string; efectivoTurno: number; fondo: number; total: number; detalle: string }) {
  const [estado, accion, guardando] = useActionState(cerrarCaja, {});
  const [fondoTxt, setFondo] = useState(String(fondo));
  const [contado, setContado] = useState("");
  const esperado = efectivoTurno + (Number(fondoTxt) || 0);
  const nContado = contado === "" ? null : Number(contado);
  const dif = nContado == null || Number.isNaN(nContado) ? null : nContado - esperado;
  if (estado.ok) {
    return <p className="rounded-xl bg-[#15803d]/12 px-3 py-2 text-sm font-semibold text-[#15803d]">{estado.ok}</p>;
  }
  return (
    <form action={accion} className="space-y-2 text-xs">
      <input type="hidden" name="desde" value={desde} />
      <input type="hidden" name="esperado" value={esperado} />
      <input type="hidden" name="total" value={total} />
      <input type="hidden" name="detalle" value={detalle} />
      <div className="grid grid-cols-3 gap-2">
        <label>
          Fondo con el que abriste
          <input name="fondo" type="number" min={0} value={fondoTxt} onChange={(e) => setFondo(e.target.value)} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Efectivo que contaste
          <input name="contado" type="number" min={0} step="0.01" required value={contado} onChange={(e) => setContado(e.target.value)} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Dejás en la caja
          <input name="deja" type="number" min={0} defaultValue={fondo} className="campo mt-1 py-1.5" />
        </label>
      </div>
      <p className="text-sm">
        Efectivo esperado: <b>{plata(esperado)}</b>.{" "}
        {dif == null ? null : dif === 0 ? (
          <b className="text-[#15803d]">Cierra justo.</b>
        ) : dif > 0 ? (
          <b className="text-[#b45309]">Sobran {plata(dif)}.</b>
        ) : (
          <b className="text-[#c92a2a]">Faltan {plata(-dif)}.</b>
        )}
      </p>
      <label className="block">
        Nota (opcional)
        <input name="nota" maxLength={200} placeholder="Ej.: faltan $500 de vuelto" className="campo mt-1 py-1.5" />
      </label>
      <div className="flex items-center gap-2">
        <button disabled={guardando} className="boton rounded-lg px-4 py-2 text-sm font-bold">
          {guardando ? "Guardando…" : "Cerrar la caja"}
        </button>
        {estado.error ? <span className="text-[#c92a2a]">{estado.error}</span> : null}
      </div>
    </form>
  );
}
