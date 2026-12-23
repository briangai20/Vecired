"use client";

import { useState, useSyncExternalStore } from "react";
import {
  conectarImpresora,
  escucharImpresora,
  esDirecta,
  guardarImpresora,
  haySerie,
  hayUSB,
  impresoraServidor,
  imprimirTicket,
  leerImpresora,
  VELOCIDADES,
  type ModoImpresora,
} from "@/lib/panel/impresora";
import { abrirCajonSinVenta } from "@/components/gestion/cajon";
import { useConCodigo } from "@/components/panel/codigo";
import { renglonesTicket, type DatosTicket } from "@/lib/panel/ticket";

const nada = () => () => {};

export function ConfigurarImpresora({ comercio, conTurnos }: { conTurnos: boolean; comercio: { nombre: string; direccion: string | null; whatsapp: string | null } }) {
  const c = useSyncExternalStore(escucharImpresora, leerImpresora, impresoraServidor);
  // Lo que puede este navegador (en el servidor todavía no se sabe).
  const usb = useSyncExternalStore(nada, hayUSB, () => false);
  const serie = useSyncExternalStore(nada, haySerie, () => false);
  const windows = useSyncExternalStore(nada, () => /Windows/.test(navigator.userAgent), () => false);
  const [msj, setMsj] = useState<{ error?: string; ok?: string }>({});
  const [ocupado, setOcupado] = useState(false);
  const conCodigo = useConCodigo();
  const directa = esDirecta(c);

  const ejemplo: DatosTicket = {
    comercio: comercio.nombre,
    direccion: comercio.direccion,
    whatsapp: comercio.whatsapp,
    numero: 123,
    fecha: "23/12/2026 18:30",
    items: [
      { nombre: "Producto de ejemplo", cantidad: 2, importe: 3000 },
      { nombre: "Otro con promo", cantidad: 1, importe: 900, descuento: 100, promo: "10 % menos" },
    ],
    total: 3900,
    descuento: 100,
    medio: "Efectivo",
    pagaCon: 4000,
    vuelto: 100,
  };

  async function hacer(accion: () => Promise<{ error?: string }>, ok: string) {
    setMsj({});
    setOcupado(true);
    const r = await accion();
    setOcupado(false);
    setMsj(r.error ? { error: r.error } : { ok });
    return !r.error;
  }
  async function elegir(modo: ModoImpresora) {
    if (modo === "usb" || modo === "serie") {
      // Si no la conecta, queda como estaba.
      if (await hacer(() => conectarImpresora(modo), "Impresora conectada. Probá con un ticket de ejemplo.")) guardarImpresora({ modo });
      return;
    }
    setMsj({});
    guardarImpresora({ modo });
  }

  const opciones: { v: ModoImpresora; t: string; d: string; no?: string }[] = [
    { v: "no", t: "Sin impresora de tickets", d: "Al cobrar no se imprime nada. El comprobante se puede mandar por WhatsApp." },
    { v: "sistema", t: "Por el sistema", d: "Con la impresora ya instalada en este equipo. Es la que va con casi todas las impresoras USB en Windows." },
    {
      v: "usb",
      t: "Directo por USB",
      d: "Sale sin preguntar y abre el cajón solo en efectivo. Para Android, Mac y Linux.",
      no: !usb ? "Este navegador no lo permite: hace falta Chrome o Edge (en iPhone no se puede)." : windows ? "En Windows casi nunca funciona: el sistema no deja. Usá “Por el sistema”." : undefined,
    },
    {
      v: "serie",
      t: "Directo por puerto serie o Bluetooth",
      d: "Sale sin preguntar y abre el cajón solo en efectivo. También en Windows, si la impresora aparece como puerto COM.",
      no: !serie ? "Este navegador no lo permite: hace falta Chrome o Edge en una compu." : undefined,
    },
  ];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
      <div className="space-y-5">
        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">1. ¿Cómo imprime este equipo?</h2>
          <div className="mt-3 space-y-2" role="radiogroup" aria-label="Cómo imprime este equipo">
            {opciones.map((o) => {
              const imposible = (o.v === "usb" && !usb) || (o.v === "serie" && !serie);
              return (
                <button
                  key={o.v}
                  type="button"
                  role="radio"
                  aria-checked={c.modo === o.v}
                  disabled={ocupado || imposible}
                  onClick={() => elegir(o.v)}
                  className={`block w-full rounded-xl border px-3 py-2.5 text-left text-sm disabled:opacity-60 ${c.modo === o.v ? "border-naranja bg-naranja/10" : "border-marino/20 hover:bg-marino/5"}`}
                >
                  <span className="font-semibold">
                    {c.modo === o.v ? "✓ " : ""}
                    {o.t}
                  </span>
                  <span className="block text-xs text-marino/65">{o.d}</span>
                  {o.no ? <span className="mt-0.5 block text-xs font-semibold text-[#b45309]">{o.no}</span> : null}
                </button>
              );
            })}
          </div>
          {directa ? (
            <button type="button" disabled={ocupado} onClick={() => elegir(c.modo)} className="mt-2 text-xs underline">
              Conectar otra impresora
            </button>
          ) : null}
          {msj.error || msj.ok ? (
            <p role={msj.error ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${msj.error ? "bg-[#c92a2a]/10 text-[#a61e1e]" : "bg-[#15803d]/10 text-[#166534]"}`}>
              {msj.error ?? msj.ok}
            </p>
          ) : null}
        </section>

        {c.modo !== "no" ? (
          <section className="caja space-y-4 p-4 sm:p-5">
            <h2 className="text-base font-bold">2. El ticket</h2>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span>Ancho del rollo:</span>
              {([58, 80] as const).map((a) => (
                <button key={a} type="button" aria-pressed={c.ancho === a} onClick={() => guardarImpresora({ ancho: a })} className={`rounded-lg border px-3 py-1.5 font-semibold ${c.ancho === a ? "border-naranja bg-naranja/10" : "border-marino/20 hover:bg-marino/5"}`}>
                  {a} mm
                </button>
              ))}
            </div>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={c.auto} onChange={(e) => guardarImpresora({ auto: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[#c2410c]" />
              <span>
                <b>Imprimir solo al cobrar.</b> Si lo sacás, queda el botón “Imprimir ticket” después de cada venta.
              </span>
            </label>
            {directa ? (
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={c.cajon} onChange={(e) => guardarImpresora({ cajon: e.target.checked })} className="mt-0.5 h-4 w-4 accent-[#c2410c]" />
                <span>
                  <b>Abrir el cajón cuando pagan en efectivo.</b> El cajón va enchufado a la impresora.
                </span>
              </label>
            ) : null}
            {c.modo === "serie" ? (
              <label className="flex flex-wrap items-center gap-2 text-sm">
                Velocidad
                <select value={c.velocidad} onChange={(e) => guardarImpresora({ velocidad: Number(e.target.value) })} className="campo w-auto px-2 py-1.5">
                  {VELOCIDADES.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <span className="text-xs text-marino/60">Si salen símbolos raros, probá con otra.</span>
              </label>
            ) : null}
            <label className="block text-sm">
              Mensaje al final
              <input value={c.pie} maxLength={120} placeholder="¡Gracias por tu compra!" onChange={(e) => guardarImpresora({ pie: e.target.value })} className="campo mt-1" />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={ocupado} onClick={() => hacer(() => imprimirTicket(ejemplo), "Mandamos el ticket de ejemplo a la impresora.")} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
                Imprimir uno de prueba
              </button>
              {directa ? (
                <button type="button" disabled={ocupado} onClick={() => hacer(() => abrirCajonSinVenta(conCodigo, conTurnos), "Mandamos la orden de abrir el cajón.")} className="rounded-xl border border-marino/20 px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
                  Probar el cajón
                </button>
              ) : null}
            </div>
          </section>
        ) : null}

        {c.modo === "sistema" ? (
          <section className="caja space-y-4 p-4 text-sm sm:p-5">
            <h2 className="text-base font-bold">3. Para que salga sin preguntar y abra el cajón</h2>
            <div>
              <p className="font-semibold">Que el cajón se abra</p>
              <p className="text-marino/70">
                Se activa una sola vez en Windows: Impresoras → tu impresora de tickets → Preferencias de impresión, y buscá “Cajón de dinero” o “Cash drawer” → abrir antes de imprimir. El nombre cambia según la marca. Así se abre con cada ticket, también si pagan con tarjeta.
              </p>
            </div>
            <div>
              <p className="font-semibold">Que no aparezca la ventana de imprimir (Chrome en Windows)</p>
              <ol className="ml-5 list-decimal space-y-1 text-marino/70">
                <li>Poné la impresora de tickets como predeterminada en Windows.</li>
                <li>Hacé una copia del acceso directo de Chrome en el escritorio, para usarla solo en la caja.</li>
                <li>
                  Clic derecho → Propiedades y, al final de “Destino”, dejá un espacio y agregá <code className="rounded bg-marino/10 px-1">--kiosk-printing</code>
                </li>
                <li>Cerrá todas las ventanas de Chrome y abrilo desde ese acceso.</li>
              </ol>
              <p className="mt-1 text-marino/70">Ojo: abierto así, todo lo que imprimas desde Chrome sale directo por esa impresora.</p>
            </div>
          </section>
        ) : null}
      </div>

      <section className="caja p-4 sm:p-5">
        <h2 className="text-base font-bold">Así sale</h2>
        <div className="mt-3 overflow-x-auto rounded-xl bg-marino/5 p-3">
          <div className={`mx-auto w-max bg-white px-3 py-4 font-mono leading-snug text-black shadow ${c.ancho === 58 ? "text-[11px]" : "text-[9.5px]"}`}>
            {renglonesTicket(ejemplo, c.ancho, c.pie).map((r, i) => (
              <div key={i} className={`whitespace-pre ${r.centro ? "text-center" : ""} ${r.negrita ? "font-bold" : ""} ${r.grande ? "text-[2em] leading-tight" : ""}`}>
                {r.texto}
              </div>
            ))}
          </div>
        </div>
        {directa ? <p className="mt-2 text-xs text-marino/60">Directo a la impresora va sin acentos, porque muchas los imprimen mal.</p> : null}
      </section>
    </div>
  );
}
