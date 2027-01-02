"use client";

import Link from "next/link";
import { useId, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { abrirTurno, cerrarTurno, movimientoTurno, type ResultadoTurno } from "@/app/panel/turno-acciones";
import { useConCodigo } from "@/components/panel/codigo";
import { plata } from "@/lib/formato";
import { contadoAlCerrar } from "@/lib/panel/caja";
import type { EstadoTurno } from "@/lib/panel/turnos";
import { escucharPendientes, leerPendientes, type Pendiente } from "@/lib/panel/ventas-pendientes";

const NADA: Pendiente[] = [];
const numero = (t: string) => (t.trim() === "" ? NaN : Number(t.replace(",", ".")));
const secundario = "rounded-xl border border-marino/20 bg-white px-3 py-2 text-sm font-semibold hover:bg-marino/5";
const hora = (f: string) => {
  const zona = "America/Argentina/Buenos_Aires";
  const d = new Date(f);
  const deHoy = d.toLocaleDateString("es-AR", { timeZone: zona }) === new Date().toLocaleDateString("es-AR", { timeZone: zona });
  return d.toLocaleString("es-AR", { timeZone: zona, hour: "2-digit", minute: "2-digit", ...(deHoy ? {} : { day: "numeric", month: "short" }) });
};

// El turno del cajero, arriba del mostrador y en Ventas y caja: abrirlo, anotar
// plata que entra o sale, y cerrarlo o pasarle la caja a otro.
export function PanelTurno({ comercioId, estado }: { comercioId: number; estado: EstadoTurno }) {
  const [abierto, setAbierto] = useState<"cerrar" | "mov" | null>(null);
  const [res, setRes] = useState<ResultadoTurno>({});
  const [ocupado, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const { turno } = estado;

  const hacer = (accion: () => Promise<ResultadoTurno>) => {
    setRes({});
    empezar(async () => {
      try {
        const r = await conCodigo(accion);
        setRes(r);
        if (!r.error) setAbierto(null);
      } catch {
        setRes({ error: "No hay conexión. Los turnos necesitan internet: probá cuando vuelva." });
      }
    });
  };

  return (
    <section aria-label="Turno" className={`rounded-2xl border p-3 text-sm sm:p-4 ${turno ? "border-marino/15 bg-marino/[0.03]" : "border-naranja-vivo bg-naranja/10"}`}>
      {turno ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p suppressHydrationWarning>
            Turno de <b>{turno.cajero}</b> <span className="text-marino/65">· desde {hora(turno.abierto)} · abrió con {plata(Number(turno.fondo))}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" aria-expanded={abierto === "mov"} onClick={() => setAbierto(abierto === "mov" ? null : "mov")} className={secundario}>
              Entra o sale plata
            </button>
            <button type="button" aria-expanded={abierto === "cerrar"} onClick={() => setAbierto(abierto === "cerrar" ? null : "cerrar")} className={secundario}>
              Cerrar o pasar el turno
            </button>
          </div>
        </div>
      ) : (
        <Abrir estado={estado} ocupado={ocupado} hacer={hacer} />
      )}
      {turno && abierto === "mov" ? <Movimiento turno={turno} ocupado={ocupado} hacer={hacer} /> : null}
      {turno && abierto === "cerrar" ? <Cerrar key={turno.id} comercioId={comercioId} turno={turno} cajeros={estado.cajeros} ocupado={ocupado} hacer={hacer} /> : null}
      {res.ok ? (
        <p role="status" className="mt-3 rounded-xl bg-white px-3 py-2 font-semibold">
          {res.ok}{" "}
          {res.cierre ? (
            <Link href={`/panel/caja/cierre/${res.cierre}`} className="text-[#c2410c] underline">
              Ver el resumen
            </Link>
          ) : null}
        </p>
      ) : null}
      {res.error ? (
        <p role="alert" className="mt-3 text-[#c92a2a]">
          {res.error}
        </p>
      ) : null}
    </section>
  );
}

type Comun = { ocupado: boolean; hacer: (accion: () => Promise<ResultadoTurno>) => void };

function Nombre({ etiqueta, valor, cambiar, cajeros }: { etiqueta: string; valor: string; cambiar: (v: string) => void; cajeros: string[] }) {
  const id = useId();
  return (
    <label className="block">
      {etiqueta}
      <input value={valor} onChange={(e) => cambiar(e.target.value)} list={id} required maxLength={40} autoComplete="off" placeholder="Nombre del cajero" className="campo mt-1 py-2" />
      <datalist id={id}>
        {cajeros.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
    </label>
  );
}

function Plata({ etiqueta, valor, cambiar, children }: { etiqueta: string; valor: string; cambiar: (v: string) => void; children?: ReactNode }) {
  return (
    <label className="block">
      {etiqueta}
      <input value={valor} onChange={(e) => cambiar(e.target.value)} inputMode="decimal" required pattern="\d+([.,]\d{1,2})?" title="Un número, sin puntos: 12500" placeholder="$" className="campo mt-1 py-2" />
      {children}
    </label>
  );
}

function Abrir({ estado, ocupado, hacer }: Comun & { estado: EstadoTurno }) {
  const [cajero, setCajero] = useState("");
  const [fondo, setFondo] = useState("");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        hacer(() => abrirTurno(cajero, numero(fondo)));
      }}
    >
      <p className="font-bold">Abrí el turno para empezar a cobrar</p>
      <p className="text-xs text-marino/70">Contá el efectivo que hay en la caja: si no coincide con lo que dejaron, queda anotado.</p>
      <div className="mt-2 grid items-start gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <Nombre etiqueta="¿Quién atiende?" valor={cajero} cambiar={setCajero} cajeros={estado.cajeros} />
        <Plata etiqueta="Efectivo que hay en la caja" valor={fondo} cambiar={setFondo}>
          {estado.deja != null ? <span className="mt-1 block text-xs text-marino/65">El último cierre dejó {plata(Number(estado.deja))}.</span> : null}
        </Plata>
        <button disabled={ocupado} className="boton rounded-xl px-5 py-2.5 font-semibold sm:mt-6">
          {ocupado ? "Abriendo…" : "Abrir turno"}
        </button>
      </div>
    </form>
  );
}

function Movimiento({ turno, ocupado, hacer }: Comun & { turno: NonNullable<EstadoTurno["turno"]> }) {
  const [tipo, setTipo] = useState("gasto");
  const [monto, setMonto] = useState("");
  const [concepto, setConcepto] = useState("");
  return (
    <form
      className="mt-3 border-t border-marino/10 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        hacer(() => movimientoTurno(tipo, numero(monto), concepto));
      }}
    >
      <p className="text-xs text-marino/70">Efectivo que sale o entra sin ser una venta: pagarle a un proveedor, un retiro del dueño o sumar cambio. Así no aparece como faltante.</p>
      <div className="mt-2 grid items-end gap-3 sm:grid-cols-[9rem_9rem_1fr_auto]">
        <label>
          Qué es
          <select value={tipo} onChange={(e) => setTipo(e.target.value)} className="campo mt-1 py-2">
            <option value="gasto">Gasto</option>
            <option value="retiro">Retiro</option>
            <option value="ingreso">Ingreso</option>
          </select>
        </label>
        <Plata etiqueta="Monto" valor={monto} cambiar={setMonto} />
        <label>
          Qué fue
          <input value={concepto} onChange={(e) => setConcepto(e.target.value)} required maxLength={120} placeholder="Ej.: pan, retiro del dueño" className="campo mt-1 py-2" />
        </label>
        <button disabled={ocupado} className="boton rounded-xl px-5 py-2.5 font-semibold">
          {ocupado ? "Guardando…" : "Anotar"}
        </button>
      </div>
      {turno.movimientos.length ? (
        <ul className="mt-3 space-y-0.5 text-xs text-marino/75">
          {turno.movimientos.map((m, i) => (
            <li key={i} className="flex justify-between gap-3">
              <span className="min-w-0 truncate">{m.concepto}</span>
              <b>
                {m.tipo === "ingreso" ? "+" : "−"}
                {plata(Number(m.monto))}
              </b>
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}

function Cerrar({ comercioId, turno, cajeros, ocupado, hacer }: Comun & { comercioId: number; turno: NonNullable<EstadoTurno["turno"]>; cajeros: string[] }) {
  const [sigueOtro, setSigueOtro] = useState(true);
  const [sigue, setSigue] = useState("");
  const [sacaTxt, setSaca] = useState<string | null>(null); // null: el sugerido
  const [dejaTxt, setDeja] = useState<string | null>(null);
  const [nota, setNota] = useState("");
  // Las ventas sin internet de este equipo entran al turno en que se suben.
  const pendientes = useSyncExternalStore(escucharPendientes, leerPendientes, () => NADA).filter((p) => p.comercio === comercioId).length;
  // Si sigue otro, lo normal es que quede todo; si se cierra, que quede el fondo con el que se abrió.
  const deja = dejaTxt ?? (sigueOtro ? "" : String(turno.fondo));
  const saca = sacaTxt ?? (sigueOtro ? "0" : "");
  const contado = contadoAlCerrar(numero(deja), numero(saca));
  if (pendientes)
    return (
      <p role="alert" className="mt-3 border-t border-marino/10 pt-3 text-[#b45309]">
        Hay {pendientes === 1 ? "1 venta" : `${pendientes} ventas`} de este equipo sin subir. Esperá a que se registren (o descartalas) antes de cerrar el turno: si no, la cuenta no cierra.
      </p>
    );
  return (
    <form
      className="mt-3 border-t border-marino/10 pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        hacer(() => cerrarTurno({ turno: turno.id, cajero: turno.cajero, contado, deja: numero(deja), nota, sigue: sigueOtro ? sigue : "" }));
      }}
    >
      <div role="radiogroup" aria-label="Qué hacés con la caja" className="flex flex-wrap gap-2">
        {[
          { v: true, t: "Sigue otro cajero" },
          { v: false, t: "Cerrar y nada más" },
        ].map((o) => (
          <button
            key={o.t}
            type="button"
            role="radio"
            aria-checked={sigueOtro === o.v}
            onClick={() => setSigueOtro(o.v)}
            className={`rounded-xl border px-3 py-2 font-semibold ${sigueOtro === o.v ? "border-naranja-vivo bg-naranja/20" : "border-marino/20 bg-white"}`}
          >
            {o.t}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-marino/70">Contá el efectivo y separá lo que dejás de lo que sacás. Al cerrar te decimos si está justo, si falta o si sobra.</p>
      <div className="mt-2 grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Plata etiqueta={sigueOtro ? "Queda en la caja para el que sigue" : "Dejás en la caja"} valor={deja} cambiar={setDeja}>
          <span className="mt-1 block text-xs text-marino/65">Abrió con {plata(Number(turno.fondo))}.</span>
        </Plata>
        <Plata etiqueta="Sacás de la caja" valor={saca} cambiar={setSaca}>
          <span className="mt-1 block text-xs text-marino/65">Sin contar lo que dejás.</span>
        </Plata>
        {sigueOtro ? <Nombre etiqueta="¿Quién sigue?" valor={sigue} cambiar={setSigue} cajeros={cajeros.filter((c) => c !== turno.cajero)} /> : null}
      </div>
      {Number.isNaN(contado) ? null : (
        <p className="mt-2">
          En total había <b>{plata(contado)}</b> en efectivo.
        </p>
      )}
      <label className="mt-3 block">
        Nota (opcional)
        <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: di mal un vuelto" className="campo mt-1 py-2" />
      </label>
      <button disabled={ocupado} className="boton mt-3 rounded-xl px-5 py-2.5 font-semibold disabled:opacity-50">
        {ocupado ? "Cerrando…" : sigueOtro ? "Pasar la caja" : "Cerrar el turno"}
      </button>
    </form>
  );
}
