"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { registrarVenta, ventaYaRegistrada } from "@/app/(sitio)/comerciante/acciones";
import { useConCodigo } from "@/components/panel/codigo";
import { plataExacta } from "@/lib/formato";
import { nombrePago } from "@/lib/panel/pagos";
import { escucharPendientes, esFaltaDeConexion, leerPendientes, marcarPendiente, sacarPendiente, type Pendiente } from "@/lib/panel/ventas-pendientes";

const VACIA: Pendiente[] = [];
const CADA = 30_000; // cada cuánto se reintenta si quedan ventas sin mandar

const escucharConexion = (avisar: () => void) => {
  window.addEventListener("online", avisar);
  window.addEventListener("offline", avisar);
  return () => {
    window.removeEventListener("online", avisar);
    window.removeEventListener("offline", avisar);
  };
};
export const useConInternet = () =>
  useSyncExternalStore(
    escucharConexion,
    () => navigator.onLine,
    () => true,
  );

const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });

// Aviso de "sin internet" y las ventas que quedaron guardadas en este equipo.
// Cuando vuelve la conexión las manda solas, de a una y en orden.
export function VentasPendientes({ comercioId }: { comercioId: number }) {
  const conInternet = useConInternet();
  const todas = useSyncExternalStore(escucharPendientes, leerPendientes, () => VACIA);
  const lista = todas.filter((p) => p.comercio === comercioId);
  const [mandando, setMandando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const ocupado = useRef(false);
  const conCodigo = useConCodigo();

  const mandar = useCallback(async () => {
    if (ocupado.current || !navigator.onLine) return;
    const cola = leerPendientes().filter((p) => p.comercio === comercioId && !p.error);
    if (!cola.length) return;
    ocupado.current = true;
    setMandando(true);
    let listas = 0;
    // Que dos pestañas abiertas no manden la misma venta a la vez.
    const trabajo = async () => {
      for (const p of leerPendientes().filter((x) => x.comercio === comercioId && !x.error)) {
        if (!navigator.onLine) break;
        try {
          if (p.dudosa) {
            const ya = await ventaYaRegistrada(comercioId, p);
            if (ya === null) break; // no se pudo revisar: se prueba más tarde
            if (ya) {
              sacarPendiente(p.id);
              listas++;
              continue;
            }
          }
          const r = await conCodigo(() => registrarVenta(comercioId, p.items, p.medio, p.cliente, p.absorbido ?? 0, null, p.lista ?? null, p.encargo ?? null, null, p.segundo ?? null));
          if (r.error) marcarPendiente(p.id, { error: r.error });
          else {
            sacarPendiente(p.id);
            listas++;
          }
        } catch (e) {
          // Se volvió a cortar: puede que haya llegado, así que se revisa la próxima vez.
          if (esFaltaDeConexion(e)) {
            marcarPendiente(p.id, { dudosa: true });
            break;
          }
          marcarPendiente(p.id, { error: "No se pudo registrar. Probá de nuevo o descartala." });
        }
      }
    };
    try {
      if (navigator.locks) await navigator.locks.request(`vecired-ventas-${comercioId}`, { ifAvailable: true }, async (l) => (l ? trabajo() : undefined));
      else await trabajo();
    } finally {
      ocupado.current = false;
      setMandando(false);
      if (listas) setAviso(`Listo: se registr${listas === 1 ? "ó 1 venta" : `aron ${listas} ventas`} que cobraste sin internet.`);
    }
  }, [comercioId, conCodigo]);

  // El service worker guarda una copia del mostrador para abrirlo sin internet (public/sw.js).
  useEffect(() => {
    navigator.serviceWorker?.register("/sw.js", { scope: "/" }).catch(() => {});
  }, []);

  // Al abrir, al volver la conexión y cada tanto mientras quede algo.
  useEffect(() => {
    const ahora = setTimeout(mandar, 500);
    window.addEventListener("online", mandar);
    const cada = setInterval(mandar, CADA);
    return () => {
      clearTimeout(ahora);
      clearInterval(cada);
      window.removeEventListener("online", mandar);
    };
  }, [mandar]);

  if (conInternet && !lista.length && !aviso) return null;
  const total = lista.reduce((t, p) => t + p.total - (p.absorbido ?? 0), 0);

  return (
    <div className="space-y-2 xl:col-span-2" aria-live="polite">
      {conInternet ? null : (
        <p className="rounded-xl border-l-4 border-[#b45309] bg-[#f59e0b]/15 px-3 py-2 text-sm">
          <b>Sin internet.</b> Podés seguir vendiendo: las ventas quedan guardadas en este equipo y se registran solas cuando vuelva la conexión. No cierres sesión ni borres los datos del navegador
          hasta que se manden.
        </p>
      )}
      {aviso ? (
        <p className="flex items-start gap-2 rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          <span className="flex-1">{aviso}</span>
          <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso" className="text-marino/50 hover:text-marino">
            ✕
          </button>
        </p>
      ) : null}
      {lista.length ? (
        <div className="rounded-xl border border-[#b45309]/40 bg-white p-3 text-sm text-marino">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">
              {lista.length === 1 ? "1 venta" : `${lista.length} ventas`} sin registrar · {plataExacta(total)}
            </p>
            <button type="button" onClick={mandar} disabled={!conInternet || mandando} className="rounded-lg bg-marino px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
              {mandando ? "Mandando…" : conInternet ? "Mandar ahora" : "Esperando conexión"}
            </button>
          </div>
          <ul className="mt-2 divide-y divide-marino/10">
            {lista.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-xs">
                <span className="font-semibold">{hora(p.creada)}</span>
                <span className="min-w-0 flex-1 truncate">
                  {p.items.length} {p.items.length === 1 ? "producto" : "productos"} · {nombrePago({ total: p.total, medio_pago: p.medio, medio2: p.segundo?.medio, monto2: p.segundo?.monto })}
                  {p.clienteNombre ? ` · ${p.clienteNombre}` : ""}
                </span>
                <b>{plataExacta(p.total - (p.absorbido ?? 0))}</b>
                {p.error ? (
                  <span className="basis-full text-[#b42318]">
                    {p.error}{" "}
                    <button
                      type="button"
                      onClick={() => {
                        marcarPendiente(p.id, { error: undefined });
                        mandar();
                      }}
                      className="font-semibold underline"
                    >
                      Reintentar
                    </button>{" "}
                    ·{" "}
                    <button type="button" onClick={() => confirm("¿Descartar esta venta? No se va a registrar.") && sacarPendiente(p.id)} className="font-semibold underline">
                      Descartar
                    </button>
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
