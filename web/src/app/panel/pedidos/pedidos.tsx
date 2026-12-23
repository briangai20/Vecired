"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { plataExacta } from "@/lib/formato";
import { demorado, enLaCalle, esEnvio, mensajeEncargo, ordenar, paraCuando, renglonesEncargo, vueltoParaLlevar, type Encargo, type EstadoEncargo } from "@/lib/panel/encargos";
import { nombreMedio } from "@/lib/panel/gestion";
import { escucharImpresora, impresoraServidor, imprimirRenglones, leerImpresora } from "@/lib/panel/impresora";
import { cantidadDe } from "@/lib/panel/peso";
import { moverEncargo } from "./acciones";

const COLUMNAS: { estado: EstadoEncargo; titulo: string; vacio: string }[] = [
  { estado: "anotado", titulo: "Para preparar", vacio: "Nada para preparar." },
  { estado: "listo", titulo: "Listos", vacio: "Ninguno esperando." },
  { estado: "en_camino", titulo: "En la calle", vacio: "Nadie en la calle." },
];
const CADA = 45_000; // cada cuánto se fija si entró algo nuevo desde otro equipo

export function Pedidos({ comercio, abiertos, cerrados }: { comercio: string; abiertos: Encargo[]; cerrados: Encargo[] }) {
  const router = useRouter();
  const calle = enLaCalle(abiertos);
  const repartidores = [...new Set([...abiertos, ...cerrados].map((e) => e.repartidor?.trim()).filter((x): x is string => !!x))].sort((a, b) => a.localeCompare(b, "es"));

  useEffect(() => {
    const mirar = () => document.visibilityState === "visible" && navigator.onLine && router.refresh();
    const cada = setInterval(mirar, CADA);
    document.addEventListener("visibilitychange", mirar);
    return () => {
      clearInterval(cada);
      document.removeEventListener("visibilitychange", mirar);
    };
  }, [router]);

  return (
    <>
      <datalist id="repartidores">
        {repartidores.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      {calle.length ? (
        <div className="caja mb-4 p-4 text-sm">
          <p className="font-bold">Repartidores</p>
          <ul className="mt-1 space-y-0.5">
            {calle.map((c) => (
              <li key={c.repartidor}>
                <b>{c.repartidor}</b>: {c.pedidos} {c.pedidos === 1 ? "pedido" : "pedidos"}
                {c.efectivo ? <> · tiene que traer <b>{plataExacta(c.efectivo)}</b> en efectivo</> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {abiertos.length ? (
        <div className="grid items-start gap-4 lg:grid-cols-3">
          {COLUMNAS.map((c) => {
            const suyos = ordenar(abiertos.filter((e) => e.estado === c.estado));
            return (
              <section key={c.estado} aria-label={c.titulo} className={suyos.length ? "" : "hidden lg:block"}>
                <h2 className="mb-2 flex items-center justify-between px-1 text-base font-bold">
                  {c.titulo}
                  <span className="rounded-full bg-naranja/15 px-2 py-0.5 text-xs text-[#c2410c]">{suyos.length}</span>
                </h2>
                {suyos.length ? (
                  <ul className="space-y-3">
                    {suyos.map((e) => (
                      <Tarjeta key={e.id} e={e} comercio={comercio} />
                    ))}
                  </ul>
                ) : (
                  <p className="caja p-4 text-sm text-marino/60">{c.vacio}</p>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="caja p-6 text-center text-sm text-marino/70">
          <p className="font-semibold text-marino">No hay pedidos pendientes.</p>
          <p className="mt-1">Para anotar uno, sumá los productos en el mostrador y tocá “Anotar como pedido”.</p>
        </div>
      )}
      {cerrados.length ? (
        <details className="caja mt-5 p-4 sm:p-5">
          <summary className="cursor-pointer text-base font-bold">Últimos terminados ({cerrados.length})</summary>
          <ul className="mt-2 divide-y divide-marino/10 text-sm">
            {cerrados.map((e) => (
              <Cerrado key={e.id} e={e} />
            ))}
          </ul>
        </details>
      ) : null}
    </>
  );
}

const CHICO = "rounded-lg border border-marino/20 px-2.5 py-1.5 text-xs font-semibold hover:bg-marino/5 disabled:opacity-50";
const GRANDE = "boton rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-50";

function Tarjeta({ e, comercio }: { e: Encargo; comercio: string }) {
  const [haciendo, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saliendo, setSaliendo] = useState(false);
  const [quien, setQuien] = useState(e.repartidor ?? "");
  const [cancelando, setCancelando] = useState(false);
  const impresora = useSyncExternalStore(escucharImpresora, leerImpresora, impresoraServidor);
  const tarde = demorado(e);
  const vuelto = vueltoParaLlevar(e);

  function mover(estado: EstadoEncargo, repartidor?: string) {
    setError(null);
    empezar(async () => {
      try {
        const r = await moverEncargo(e.id, estado, repartidor);
        if (r.error) return setError(r.error);
        setSaliendo(false);
        setCancelando(false);
      } catch {
        setError("No se pudo guardar. Revisá la conexión y probá de nuevo.");
      }
    });
  }
  const entregar = e.cobrado ? (
    <button type="button" disabled={haciendo} onClick={() => mover("entregado")} className={GRANDE}>
      Entregado
    </button>
  ) : (
    <Link href={`/panel/mostrador?pedido=${e.id}&para=entregar`} className={GRANDE}>
      Cobrar y entregar
    </Link>
  );

  return (
    <li className={`caja p-4 text-sm ${tarde ? "ring-2 ring-[#c92a2a]/50" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-base font-bold break-words">
          N.º {e.numero} · {e.nombre}
        </p>
        <span className="shrink-0 rounded-md bg-marino/8 px-1.5 py-0.5 text-[11px] font-semibold">{e.tipo === "envio" ? "🛵 Envío" : "🛍 Retira"}</span>
      </div>
      <p className={`mt-0.5 font-semibold ${tarde ? "text-[#c92a2a]" : "text-marino/75"}`}>
        {tarde ? "Demorado · " : ""}
        {paraCuando(e.para)}
      </p>
      {e.direccion ? (
        <a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.direccion)}`} target="_blank" rel="noopener noreferrer" className="mt-1 block break-words underline">
          📍 {e.direccion}
        </a>
      ) : null}
      {e.repartidor && e.estado === "en_camino" ? <p className="mt-1">Lo lleva <b>{e.repartidor}</b></p> : null}
      <ul className="mt-2 space-y-0.5">
        {e.items.map((i, n) => (
          <li key={n} className="break-words">
            {esEnvio(i) ? <span className="text-marino/60">Envío {plataExacta(i.precio)}</span> : cantidadDe(i.cantidad, i.unidad, i.nombre)}
          </li>
        ))}
      </ul>
      {e.nota ? <p className="mt-2 rounded-lg bg-[#f59e0b]/15 px-2 py-1 font-semibold break-words">{e.nota}</p> : null}
      <p className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <b className="text-lg">{plataExacta(e.total)}</b>
        {e.cobrado ? <span className="font-semibold text-[#15803d]">✓ Pagado</span> : <span className="text-marino/65">sin cobrar{e.medio ? ` · ${nombreMedio(e.medio)}` : ""}</span>}
      </p>
      {vuelto ? (
        <p className="text-xs font-semibold text-[#b45309]">
          Paga con {plataExacta(e.pagaCon)}: {e.tipo === "envio" ? "llevar" : "preparar"} {plataExacta(vuelto)} de vuelto
        </p>
      ) : null}

      {saliendo ? (
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            mover("en_camino", quien);
          }}
          className="mt-3 flex flex-wrap items-end gap-2"
        >
          <label className="min-w-0 flex-1 basis-32 text-xs">
            ¿Quién lo lleva? (opcional)
            <input value={quien} onChange={(ev) => setQuien(ev.target.value)} list="repartidores" maxLength={60} autoFocus className="campo mt-1 py-1.5 text-sm" />
          </label>
          <button disabled={haciendo} className={GRANDE}>
            Salió
          </button>
          <button type="button" onClick={() => setSaliendo(false)} className="py-2 text-xs underline">
            Volver
          </button>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {e.estado === "anotado" ? (
            <button type="button" disabled={haciendo} onClick={() => mover("listo")} className={GRANDE}>
              Ya está listo
            </button>
          ) : e.estado === "listo" && e.tipo === "envio" ? (
            <button type="button" disabled={haciendo} onClick={() => setSaliendo(true)} className={GRANDE}>
              Sale a repartir
            </button>
          ) : (
            entregar
          )}
          <BotonWhatsapp telefono={e.telefono} texto={mensajeEncargo(e, comercio)} titulo={`Avisarle a ${e.nombre}`} className={CHICO}>
            WhatsApp
          </BotonWhatsapp>
          {impresora.modo !== "no" ? (
            <button type="button" onClick={() => setTimeout(() => imprimirRenglones(renglonesEncargo(e, comercio, impresora.ancho)).then((r) => setError(r.error ?? null)), 60)} className={CHICO}>
              Imprimir
            </button>
          ) : null}
        </div>
      )}
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer text-marino/60">Más opciones</summary>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {e.cobrado ? null : (
            <>
              <Link href={`/panel/mostrador?pedido=${e.id}`} className={CHICO}>
                Cambiar
              </Link>
              <Link href={`/panel/mostrador?pedido=${e.id}&para=cobrar`} className={CHICO}>
                Lo paga ahora
              </Link>
            </>
          )}
          {e.estado !== "en_camino" && (e.estado === "anotado" || e.tipo === "envio") ? (
            e.cobrado ? (
              <button type="button" disabled={haciendo} onClick={() => mover("entregado")} className={CHICO}>
                Ya se entregó
              </button>
            ) : (
              <Link href={`/panel/mostrador?pedido=${e.id}&para=entregar`} className={CHICO}>
                Cobrar y entregar
              </Link>
            )
          ) : null}
          {e.estado !== "anotado" ? (
            <button type="button" disabled={haciendo} onClick={() => mover(e.estado === "en_camino" ? "listo" : "anotado")} className={CHICO}>
              {e.estado === "en_camino" ? "Volvió sin entregar" : "Todavía no está listo"}
            </button>
          ) : null}
          {e.cobrado ? (
            <p className="basis-full text-marino/60">Ya está cobrado: para cambiarlo o cancelarlo, primero anulá la venta en el mostrador.</p>
          ) : cancelando ? (
            <span className="flex basis-full flex-wrap items-center gap-2">
              ¿Cancelar el pedido de {e.nombre}?
              <button type="button" disabled={haciendo} onClick={() => mover("cancelado")} className="rounded-lg bg-[#c92a2a] px-2.5 py-1.5 font-semibold text-white">
                Sí, cancelar
              </button>
              <button type="button" onClick={() => setCancelando(false)} className="underline">
                No
              </button>
            </span>
          ) : (
            <button type="button" onClick={() => setCancelando(true)} className={`${CHICO} text-[#c92a2a]`}>
              Cancelar pedido
            </button>
          )}
          {e.telefono ? (
            <a href={`tel:${e.telefono.replace(/[^\d+]/g, "")}`} className={CHICO}>
              Llamar
            </a>
          ) : null}
        </div>
      </details>
      {error ? (
        <p role="alert" className="mt-2 rounded-lg bg-[#c92a2a]/10 px-2 py-1.5 text-xs text-[#a61e1e]">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function Cerrado({ e }: { e: Encargo }) {
  const [haciendo, empezar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const cuando = e.terminado ? new Date(e.terminado).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }) : "";
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
      <span className="min-w-0 flex-1 basis-48">
        <b className="break-words">
          N.º {e.numero} · {e.nombre}
        </b>
        <span className="block text-xs text-marino/60">
          {e.estado === "cancelado" ? "Cancelado" : e.cobrado ? "Entregado" : "Entregado, sin venta"} {cuando} · {e.tipo === "envio" ? `envío${e.repartidor ? ` (${e.repartidor})` : ""}` : "retiró"}
        </span>
        {error ? <span role="alert" className="block text-xs text-[#a61e1e]">{error}</span> : null}
      </span>
      <span className={`font-bold ${e.estado === "cancelado" ? "line-through opacity-60" : ""}`}>{plataExacta(e.total)}</span>
      <button
        type="button"
        disabled={haciendo}
        onClick={() =>
          empezar(async () => {
            const r = await moverEncargo(e.id, e.estado === "cancelado" ? "anotado" : "listo").catch(() => ({ error: "No se pudo guardar. Revisá la conexión." }));
            setError(r.error ?? null);
          })
        }
        className="text-xs underline disabled:opacity-50"
      >
        Reabrir
      </button>
    </li>
  );
}
