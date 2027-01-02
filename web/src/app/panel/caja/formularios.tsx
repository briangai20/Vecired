"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { plata } from "@/lib/formato";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { contadoAlCerrar, diferenciaCierre, efectivoEsperado } from "@/lib/panel/caja";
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
            ["absorbido", "Absorbido (sin cambio)"],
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
            {MEDIOS_PARA_ELEGIR.map((m) => (
              <option key={m.v} value={m.v}>
                {m.t}
              </option>
            ))}
          </select>
        </label>
        <label className="col-span-2">
          Qué fue
          <input name="concepto" required maxLength={120} placeholder="Ej.: limpieza, retiro del dueño" className="campo mt-1 py-1.5" />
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
// Qué se cierra: todo el turno o, si la caja quedó sin cerrar algún día, solo
// hasta el fin de ese día (hasta). Cada opción trae sus propias cuentas.
type OpcionCierre = { clave: string; titulo: string; hasta?: string; efectivoTurno: number; total: number; detalle: string; absorbido?: number };
type DatosCierre = { desde: string; fondo: number; opciones: OpcionCierre[] };

export function FormCierre(datos: DatosCierre) {
  const [estado, accion, guardando] = useActionState(cerrarCaja, {});
  // Al cerrar, la página ya trae el turno nuevo: el aviso queda hasta que lo cierren.
  const [visto, setVisto] = useState<typeof estado | null>(null);
  if (estado.ok && visto !== estado) {
    return (
      <div className="space-y-2">
        <p role="status" className="rounded-xl bg-[#15803d]/12 px-3 py-2 text-sm font-semibold text-[#15803d]">
          {estado.ok}
        </p>
        <div className="flex flex-wrap gap-2">
          {estado.id ? (
            <Link href={`/panel/caja/cierre/${estado.id}`} className="boton rounded-lg px-3 py-1.5 text-xs font-semibold">
              Ver resumen: imprimir o WhatsApp
            </Link>
          ) : null}
          <button type="button" onClick={() => setVisto(estado)} className="rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5">
            Listo, empezar el turno nuevo
          </button>
        </div>
      </div>
    );
  }
  return <ElegirCierre key={datos.desde} {...datos} accion={accion} guardando={guardando} error={estado.error} />;
}

function ElegirCierre({ desde, fondo, opciones, ...resto }: DatosCierre & { accion: (d: FormData) => void; guardando: boolean; error?: string }) {
  const [clave, setClave] = useState(opciones[0]?.clave ?? "todo");
  const op = opciones.find((o) => o.clave === clave) ?? opciones[0];
  if (!op) return null;
  return (
    <div className="space-y-2 text-xs">
      {opciones.length > 1 ? (
        <fieldset className="space-y-1 rounded-lg border border-naranja-vivo/50 bg-naranja/10 p-2.5">
          <legend className="px-1 font-semibold">Qué cerrás</legend>
          {opciones.map((o) => (
            <label key={o.clave} className="flex items-start gap-2">
              <input type="radio" name="que-cierra" checked={o.clave === clave} onChange={() => setClave(o.clave)} className="mt-0.5 accent-[#ff6b2c]" />
              <span className="first-letter:uppercase">{o.titulo}</span>
            </label>
          ))}
        </fieldset>
      ) : null}
      <CamposCierre key={op.clave} desde={desde} fondo={fondo} {...op} {...resto} />
    </div>
  );
}

function CamposCierre({
  desde,
  hasta,
  efectivoTurno,
  fondo,
  total,
  detalle,
  absorbido = 0,
  accion,
  guardando,
  error,
}: Omit<OpcionCierre, "clave" | "titulo"> & { desde: string; fondo: number; accion: (d: FormData) => void; guardando: boolean; error?: string }) {
  const [fondoTxt, setFondo] = useState(String(fondo));
  const [dejaTxt, setDeja] = useState(String(fondo));
  const [saca, setSaca] = useState("");
  const [reajuste, setReajuste] = useState("");
  const nReajuste = Math.max(0, Number(reajuste.replace(",", ".")) || 0);
  const esperado = efectivoEsperado(efectivoTurno, Number(fondoTxt) || 0) - nReajuste;
  const nContado = saca === "" || dejaTxt === "" ? null : contadoAlCerrar(Number(dejaTxt), Number(saca));
  const dif = nContado == null || Number.isNaN(nContado) ? null : diferenciaCierre(nContado, esperado);
  return (
    <form action={accion} className="space-y-2 text-xs">
      <input type="hidden" name="desde" value={desde} />
      {hasta ? <input type="hidden" name="hasta" value={hasta} /> : null}
      <input type="hidden" name="esperado" value={esperado + nReajuste} />
      <input type="hidden" name="contado" value={nContado ?? ""} />
      <input type="hidden" name="total" value={total} />
      <input type="hidden" name="detalle" value={detalle} />
      <div className="grid grid-cols-3 items-end gap-2">
        <label>
          Fondo con el que abriste
          <input name="fondo" type="number" min={0} value={fondoTxt} onChange={(e) => setFondo(e.target.value)} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Dejás en la caja
          <input name="deja" type="number" min={0} step="0.01" required value={dejaTxt} onChange={(e) => setDeja(e.target.value)} className="campo mt-1 py-1.5" />
        </label>
        <label>
          Sacás de la caja
          <input type="number" min={0} step="0.01" required value={saca} onChange={(e) => setSaca(e.target.value)} className="campo mt-1 py-1.5" />
        </label>
      </div>
      <p className="text-marino/70">
        En “Sacás de la caja” no cuentes lo que dejás.{nContado == null || Number.isNaN(nContado) ? "" : ` En total había ${plata(nContado)}.`}
      </p>
      <details className={`rounded-lg bg-[#b45309]/8 px-2.5 py-2 ${hasta ? "hidden" : ""}`} open={!!reajuste || (dif != null && dif < 0)}>
        <summary className="cursor-pointer font-semibold text-[#92400e]">
          Reajuste: plata que absorbió el comercio{absorbido ? ` (ya anotado: ${plata(absorbido)})` : ""}
        </summary>
        <p className="mt-1 text-marino/70">
          Si no tenías cambio y le bonificaste algo a un cliente sin anotarlo en la venta, ponelo acá: se descuenta del efectivo esperado y queda registrado.
        </p>
        <div className="mt-1.5 grid grid-cols-[7rem_1fr] gap-2">
          <label>
            Monto
            <input name="reajuste" type="number" min={0} step="0.01" value={reajuste} onChange={(e) => setReajuste(e.target.value)} className="campo mt-1 py-1.5" />
          </label>
          <label>
            Por qué
            <input name="motivo_reajuste" maxLength={90} placeholder="Ej.: sin cambio" className="campo mt-1 py-1.5" />
          </label>
        </div>
      </details>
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
          {guardando ? "Guardando…" : hasta ? "Cerrar ese día" : "Cerrar la caja"}
        </button>
        {error ? <span className="text-[#c92a2a]">{error}</span> : null}
      </div>
    </form>
  );
}
