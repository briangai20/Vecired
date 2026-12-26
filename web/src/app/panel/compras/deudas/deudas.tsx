"use client";

import { useState, useTransition } from "react";
import { useConCodigo } from "@/components/panel/codigo";
import { VerMas } from "@/components/panel/ver-mas";
import { plataExacta } from "@/lib/formato";
import { textoVence, type Deuda, type Movimiento } from "@/lib/panel/deudas";
import { montoTexto } from "@/lib/panel/factura";
import { MEDIOS_PARA_ELEGIR, nombreMedio } from "@/lib/panel/gestion";
import { anotarDeudaProveedor, borrarDeProveedor, pagarProveedor, type Resultado } from "../../gestion-acciones";

const dia = (f: string) => f.slice(0, 10).split("-").reverse().join("/");
const COLOR = { vencida: "font-semibold text-[#b42318]", pronto: "font-semibold text-[#b45309]" };
const medio = (m: string | null) => (m === "cheque" ? "Cheque" : nombreMedio(m ?? "otro"));

// Hace la acción (pide el código si hace falta) y guarda cómo salió.
function useAccion() {
  const [estado, setEstado] = useState<Resultado>({});
  const [haciendo, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const hacer = (accion: () => Promise<Resultado>, alTerminar?: () => void) => {
    setEstado({});
    empezar(async () => {
      try {
        const r = await conCodigo(accion);
        setEstado(r);
        if (!r.error) alTerminar?.();
      } catch {
        setEstado({ error: "No se pudo guardar. Revisá la conexión." });
      }
    });
  };
  return { estado, haciendo, hacer };
}

const Aviso = ({ estado }: { estado: Resultado }) =>
  estado.error ? (
    <p role="alert" className="text-xs text-[#a61e1e]">
      {estado.error}
    </p>
  ) : estado.ok ? (
    <p role="status" className="text-xs font-semibold text-[#15803d]">
      {estado.ok}
    </p>
  ) : null;

type Fila = Deuda & { que: string };

export function CuentaDe({ proveedor, nombre, saldo, deudas, hoy, abierto }: { proveedor: number | null; nombre: string; saldo: number; deudas: Fila[]; hoy: string; abierto: boolean }) {
  // Qué se está pagando: una compra o deuda, o todo lo del proveedor.
  const [pagando, setPagando] = useState<string | null>(null);
  const [listo, setListo] = useState<string | null>(null);
  const primera = deudas[0] ? textoVence(deudas[0].vence, hoy) : null;
  const alPagar = (ok: string) => {
    setPagando(null);
    setListo(ok);
  };
  return (
    <details open={abierto} className="caja group p-4 sm:p-5">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate font-bold">{nombre}</span>
          {primera ? <span className={`block text-xs ${primera.apuro ? COLOR[primera.apuro] : "text-marino/65"}`}>{primera.t}</span> : null}
        </span>
        <span className="shrink-0 text-right">
          <span className={`block text-lg font-black ${saldo < 0 ? "text-[#15803d]" : ""}`}>{saldo < 0 ? `A favor ${plataExacta(-saldo)}` : plataExacta(saldo)}</span>
          <span className="block text-xs font-semibold text-[#c2410c]">
            <span className="group-open:hidden">Ver y pagar</span>
            <span className="hidden group-open:inline">Cerrar</span>
          </span>
        </span>
      </summary>
      {listo ? (
        <p role="status" className="mt-3 rounded-lg bg-[#15803d]/10 px-3 py-2 text-xs font-semibold text-[#166534]">
          {listo}
        </p>
      ) : null}
      {deudas.length ? (
        <>
          <ul className="mt-3 divide-y divide-marino/10 border-t border-marino/10">
            {deudas.map((d) => {
              const v = textoVence(d.vence, hoy);
              return (
                <li key={d.clave} className="py-2.5 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold break-words">{d.que}</p>
                      <p className="text-xs text-marino/65">
                        {dia(d.dia)} · <span className={v.apuro ? COLOR[v.apuro] : ""}>{v.t}</span>
                      </p>
                      {d.falta < d.total ? <p className="text-xs text-marino/65">Pagaste {plataExacta(Math.round((d.total - d.falta) * 100) / 100)} de {plataExacta(d.total)}</p> : null}
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold">{plataExacta(d.falta)}</p>
                      <button type="button" onClick={() => setPagando(pagando === d.clave ? null : d.clave)} className="mt-1 rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5">
                        Pagar
                      </button>
                    </div>
                  </div>
                  {pagando === d.clave ? <FormPago proveedor={proveedor} debe={d.falta} compra={d.compra} deuda={d.deuda} alPagar={alPagar} cerrar={() => setPagando(null)} /> : null}
                </li>
              );
            })}
          </ul>
          {deudas.length > 1 ? (
            pagando === "todo" ? (
              <FormPago proveedor={proveedor} debe={saldo} alPagar={alPagar} cerrar={() => setPagando(null)} />
            ) : (
              <button type="button" onClick={() => setPagando("todo")} className="boton mt-2 w-full rounded-xl px-4 py-2.5 text-sm font-semibold sm:w-auto">
                Pagar todo o una parte
              </button>
            )
          ) : null}
        </>
      ) : null}
    </details>
  );
}

function FormPago({ proveedor, debe, compra, deuda, alPagar, cerrar }: { proveedor: number | null; debe: number; compra?: number; deuda?: number; alPagar: (ok: string) => void; cerrar: () => void }) {
  const [monto, setMonto] = useState(debe.toFixed(2).replace(/\.00$/, "").replace(".", ","));
  const [con, setCon] = useState("efectivo");
  const [caja, setCaja] = useState(true);
  const [nota, setNota] = useState("");
  const { estado, haciendo, hacer } = useAccion();
  const n = Number(montoTexto(monto) || 0);
  function pagar(e: React.FormEvent) {
    e.preventDefault();
    let ok = "";
    hacer(
      async () => {
        const r = await pagarProveedor({ proveedor, monto: n, medio: con, caja: caja && con !== "cheque", compra, deuda, nota });
        ok = r.ok ?? "";
        return r;
      },
      () => alPagar(ok),
    );
  }
  return (
    <form onSubmit={pagar} className="mt-2 space-y-2 rounded-xl bg-marino/[0.04] p-3 text-xs">
      <div className="grid grid-cols-2 gap-2">
        <label>
          Cuánto pagás
          <input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" required className="campo mt-1 py-1.5" />
        </label>
        <label>
          Con qué
          <select value={con} onChange={(e) => setCon(e.target.value)} className="campo mt-1 py-1.5">
            {MEDIOS_PARA_ELEGIR.map((m) => (
              <option key={m.v} value={m.v}>
                {m.t}
              </option>
            ))}
            <option value="cheque">Cheque</option>
          </select>
        </label>
        <label className="col-span-2">
          Nota (opcional)
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={120} className="campo mt-1 py-1.5" />
        </label>
      </div>
      {n > debe ? (
        <p className="font-semibold text-[#b45309]">Es más de lo que falta: {plataExacta(debe)}.</p>
      ) : n > 0 && n < debe ? (
        <p>Quedan {plataExacta(Math.round((debe - n) * 100) / 100)} por pagar.</p>
      ) : null}
      {con === "cheque" ? null : (
        <label className="flex items-start gap-2">
          <input type="checkbox" checked={caja} onChange={(e) => setCaja(e.target.checked)} className="mt-0.5 accent-[#ff6b2c]" />
          <span>Salió de la caja del local (se anota solo como gasto)</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={haciendo || !(n > 0) || n > debe} className="boton rounded-lg px-4 py-2 font-semibold">
          {haciendo ? "Guardando…" : "Anotar el pago"}
        </button>
        <button type="button" onClick={cerrar} className="px-2 py-2 underline">
          Cancelar
        </button>
      </div>
      <Aviso estado={estado} />
    </form>
  );
}

export function AnotarDeuda({ proveedores, hoy }: { proveedores: { id: number; nombre: string }[]; hoy: string }) {
  const { estado, haciendo, hacer } = useAccion();
  const [vuelta, setVuelta] = useState(0);
  if (!proveedores.length) return <p className="mt-2 text-sm text-marino/65">Primero sumá tus proveedores en Compras.</p>;
  return (
    <form
      key={vuelta}
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const t = (k: string) => String(d.get(k) ?? "");
        hacer(
          () => anotarDeudaProveedor({ proveedor: Number(t("proveedor")), monto: Number(montoTexto(t("monto")) || 0), vence: t("vence"), nota: t("nota") }),
          () => setVuelta((v) => v + 1),
        );
      }}
      className="mt-2 space-y-2 text-xs"
    >
      <p className="text-marino/65">Lo que ya debías, o algo que no cargaste como compra.</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2">
          Proveedor
          <select name="proveedor" required defaultValue="" className="campo mt-1 py-1.5">
            <option value="" disabled>
              Elegí uno
            </option>
            {proveedores.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nombre}
              </option>
            ))}
          </select>
        </label>
        <label>
          Cuánto debés
          <input name="monto" inputMode="decimal" required placeholder="$ 0" className="campo mt-1 py-1.5" />
        </label>
        <label>
          Vence (opcional)
          <input name="vence" type="date" min={`${Number(hoy.slice(0, 4)) - 5}-01-01`} className="campo mt-1 py-1.5" />
        </label>
        <label className="col-span-2">
          Qué es (opcional)
          <input name="nota" maxLength={120} placeholder="Ej.: saldo de noviembre" className="campo mt-1 py-1.5" />
        </label>
      </div>
      <button disabled={haciendo} className="boton rounded-lg px-4 py-2 font-semibold">
        {haciendo ? "Guardando…" : "Anotar"}
      </button>
      <Aviso estado={estado} />
    </form>
  );
}

export function Pagos({ movimientos }: { movimientos: (Omit<Movimiento, "monto"> & { monto: number; nombre: string; que: string | null })[] }) {
  const { estado, haciendo, hacer } = useAccion();
  if (!movimientos.length) return <p className="mt-2 text-sm text-marino/65">Todavía no anotaste ningún pago.</p>;
  return (
    <>
      <Aviso estado={estado} />
      <VerMas inicial={8} className="mt-1 divide-y divide-marino/10">
        {movimientos.map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-3 py-2 text-sm">
            <span className="min-w-0">
              <span className="block truncate font-semibold">{m.nombre}</span>
              <span className="block text-xs break-words text-marino/65">
                {new Date(m.creado_en).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" })} ·{" "}
                {[m.tipo === "pago" ? `Pago, ${medio(m.medio_pago).toLowerCase()}` : "Deuda anotada", m.que, m.nota].filter(Boolean).join(" · ")}
              </span>
            </span>
            <span className="shrink-0 text-right">
              <span className={`block font-bold ${m.tipo === "pago" ? "text-[#15803d]" : ""}`}>{plataExacta(m.monto)}</span>
              <button
                type="button"
                disabled={haciendo}
                onClick={() => confirm(`¿Borrar ${m.tipo === "pago" ? "este pago" : "esta deuda"} de ${plataExacta(m.monto)}?`) && hacer(() => borrarDeProveedor(m.id))}
                className="text-xs text-[#a61e1e] underline"
              >
                Borrar
              </button>
            </span>
          </li>
        ))}
      </VerMas>
    </>
  );
}
