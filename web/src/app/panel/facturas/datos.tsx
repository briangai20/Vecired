"use client";

import { useActionState, useState, useTransition } from "react";
import { guardarDatosARCA, probarARCA, type EstadoDatos } from "./acciones";

type Datos = {
  cuit: string;
  razon_social: string;
  domicilio: string;
  condicion: "monotributo" | "exento";
  punto_venta: number;
  inicio_actividades: string | null;
  ingresos_brutos: string | null;
} | null;

// Los datos fiscales del comercio (van impresos en cada factura). Al guardar,
// si cambió el CUIT o el punto de venta, se prueba sola la conexión con ARCA.
export function FormDatosARCA({ datos, sugeridos, puedeEditar }: { datos: Datos; sugeridos: { razon: string; domicilio: string; cuit: string }; puedeEditar: boolean }) {
  const [estado, accion, guardando] = useActionState<EstadoDatos, FormData>(guardarDatosARCA, {});
  const c = estado.campos ?? {};
  const error = (k: string) => (c[k] ? <span className="mt-1 block text-xs text-[#b42318]">{c[k]}</span> : null);
  return (
    <form action={accion} className="mt-3 grid gap-3 sm:grid-cols-2">
      <fieldset disabled={!puedeEditar || guardando} className="contents">
        <label className="text-sm font-semibold">
          CUIT
          <input name="cuit" inputMode="numeric" required defaultValue={datos?.cuit ?? sugeridos.cuit} placeholder="20-12345678-9" className="campo mt-1 py-1.5" />
          {error("cuit")}
        </label>
        <label className="text-sm font-semibold">
          Nombre o razón social
          <input name="razon_social" required maxLength={120} defaultValue={datos?.razon_social ?? sugeridos.razon} className="campo mt-1 py-1.5" />
          {error("razon_social")}
        </label>
        <label className="text-sm font-semibold sm:col-span-2">
          Domicilio (el que figura en ARCA)
          <input name="domicilio" required maxLength={160} defaultValue={datos?.domicilio ?? sugeridos.domicilio} className="campo mt-1 py-1.5" />
          {error("domicilio")}
        </label>
        <label className="text-sm font-semibold">
          Condición frente al IVA
          <select name="condicion" defaultValue={datos?.condicion ?? "monotributo"} className="campo mt-1 py-1.5">
            <option value="monotributo">Monotributista</option>
            <option value="exento">IVA exento</option>
          </select>
        </label>
        <label className="text-sm font-semibold">
          Punto de venta (el que creaste para VeciRed)
          <input name="punto_venta" type="number" min={1} max={99998} required defaultValue={datos?.punto_venta ?? ""} placeholder="Ej.: 2" className="campo mt-1 py-1.5" />
          {error("punto_venta")}
        </label>
        <label className="text-sm font-semibold">
          Inicio de actividades <span className="font-normal text-marino/60">(opcional)</span>
          <input name="inicio_actividades" type="date" defaultValue={datos?.inicio_actividades ?? ""} className="campo mt-1 py-1.5" />
          {error("inicio_actividades")}
        </label>
        <label className="text-sm font-semibold">
          Ingresos brutos <span className="font-normal text-marino/60">(opcional)</span>
          <input name="ingresos_brutos" maxLength={30} defaultValue={datos?.ingresos_brutos ?? ""} placeholder="N.º o “Exento”" className="campo mt-1 py-1.5" />
        </label>
      </fieldset>
      {puedeEditar ? (
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70" disabled={guardando}>
            {guardando ? "Guardando y probando con ARCA…" : "Guardar datos"}
          </button>
          <Aviso ok={estado.ok} error={estado.error} />
        </div>
      ) : (
        <p className="text-sm text-marino/70 sm:col-span-2">Estos datos los carga el dueño del comercio.</p>
      )}
    </form>
  );
}

export function BotonProbar() {
  const [r, setR] = useState<{ ok?: string; error?: string }>({});
  const [probando, empezar] = useTransition();
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button type="button" disabled={probando} onClick={() => empezar(async () => setR(await probarARCA()))} className="rounded-xl border border-marino/20 bg-white px-4 py-2 text-sm font-semibold hover:bg-marino/5 disabled:opacity-70">
        {probando ? "Probando con ARCA…" : "Probar conexión"}
      </button>
      <Aviso ok={r.ok} error={r.error} />
    </div>
  );
}

function Aviso({ ok, error }: { ok?: string; error?: string }) {
  return (
    <span role="status" aria-live="polite" className="min-w-0 text-sm">
      {error ? <span className="font-semibold break-words text-[#b42318]">✖ {error}</span> : ok ? <span className="font-semibold text-[#15803d]">✔ {ok}</span> : null}
    </span>
  );
}
