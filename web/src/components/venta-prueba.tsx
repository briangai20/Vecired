"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { plataExacta } from "@/lib/formato";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { calcularVuelto, pagosSugeridos } from "@/lib/panel/vuelto";
import { sinAcentos } from "@/lib/rubros";
import { cobrarPrueba, lineasPrueba, RUBROS_PRUEBA, sumarPrueba, totalPrueba, ventaPruebaNueva, type MedioPrueba, type Resumen } from "@/lib/venta-prueba";

const OPCIONES: { v: MedioPrueba; t: string }[] = [
  ...MEDIOS_PARA_ELEGIR.map((m) => ({ v: m.v as MedioPrueba, t: `${m.icono} ${m.t}` })),
  { v: "fiado", t: "📒 Cta. corriente (fiado)" },
];
const POR: Record<MedioPrueba, string> = { efectivo: "efectivo", transferencia: "transferencia", debito: "débito", credito: "crédito", qr: "QR", fiado: "cuenta corriente" };

// Venta de mentira para que el comerciante pruebe el mostrador sin crear una
// cuenta. Lo que está en la tarjeta blanca copia al mostrador del panel
// (components/gestion/mostrador.tsx) con menos cosas a la vista: si cambia
// aquel, revisar este. Lo de afuera es la guía de la prueba.
export function VentaPrueba({ crear }: { crear: string }) {
  const [v, setV] = useState(ventaPruebaNueva);
  const [medio, setMedio] = useState<MedioPrueba>("efectivo");
  const [pagaCon, setPagaCon] = useState("");
  const [busca, setBusca] = useState("");
  const guia = useRef<HTMLDivElement>(null);
  const tituloResumen = useRef<HTMLHeadingElement>(null);
  const cobro = useRef<HTMLDivElement>(null);

  const rubro = RUBROS_PRUEBA[v.rubro];
  const lineas = lineasPrueba(v);
  const total = totalPrueba(v);
  const vuelto = calcularVuelto(total, Number(pagaCon));
  const productos = rubro.productos.map((p, i) => ({ ...p, i, stock: v.stock[v.rubro][i], lleva: v.venta[i] ?? 0 }));
  const enLista = productos.filter((p) => sinAcentos(p.nombre).includes(sinAcentos(busca.trim()))).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));

  // Al terminar una venta, lleva al resumen.
  useEffect(() => {
    if (!v.hechas) return;
    tituloResumen.current?.focus({ preventScroll: true });
    guia.current?.scrollIntoView({ block: "start", behavior: suave() });
  }, [v.hechas]);

  const cambiar = (i: number, cuanto: number) => {
    setV(sumarPrueba(v, i, cuanto));
    setPagaCon("");
  };
  const cobrar = () => {
    const nueva = cobrarPrueba(v, medio, Number(pagaCon));
    if (nueva === v) return;
    setV(nueva);
    setMedio("efectivo");
    setPagaCon("");
    setBusca("");
  };

  return (
    <section id="venta-de-prueba" aria-labelledby="titulo-prueba" className="scroll-mt-[calc(var(--alto-encabezado)+1rem)] text-marino">
      <h2 id="titulo-prueba" className="text-[1.65rem] leading-tight font-black tracking-tight sm:text-3xl">
        Hacé una venta de prueba
      </h2>
      <p className="mt-0.5 max-sm:text-[0.95rem]">Tocá lo que te piden y cobrá. Sin crear cuenta.</p>

      <div ref={guia} className={`mt-3 grid scroll-mt-[calc(var(--alto-encabezado)+0.75rem)] gap-3 lg:grid-cols-[1fr_25rem] lg:gap-6 ${v.resumen ? "lg:items-start" : "lg:items-end"}`}>
        {v.resumen ? (
          <div className="rounded-3xl border-2 border-[#1d7a4f] bg-white p-4 max-lg:order-1 sm:p-5">
            <h3 ref={tituloResumen} tabIndex={-1} className="text-2xl font-black tracking-tight outline-none">
              Todo esto se anotó solo
            </h3>
            <ListaResumen r={v.resumen} />
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              <Link href={crear} className="boton rounded-xl px-6 py-3 font-semibold">
                Sumá tu comercio gratis
              </Link>
              <button type="button" onClick={() => setV({ ...v, resumen: null })} className="min-h-11 px-1 text-sm underline">
                Hacer otra venta
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div role="group" aria-label="Tu rubro" className="flex flex-wrap gap-1.5">
              {RUBROS_PRUEBA.map((r, i) => (
                <button
                  key={r.nombre}
                  type="button"
                  aria-pressed={i === v.rubro}
                  onClick={() => {
                    setV({ ...v, rubro: i, venta: {} });
                    setPagaCon("");
                    setBusca("");
                  }}
                  className="min-h-11 rounded-full border border-marino/25 bg-white px-2.5 text-[13px] font-semibold aria-pressed:border-marino aria-pressed:bg-marino aria-pressed:text-white sm:px-4 sm:text-sm"
                >
                  {r.nombre}
                </button>
              ))}
            </div>
            <p className="flex items-center gap-2.5 font-semibold">
              <Cliente />
              <span className="rounded-2xl rounded-bl-sm bg-marino px-4 py-2 text-white">{v.hechas ? "Hola, ¿me cobrás esto?" : rubro.pide}</span>
            </p>
          </div>
        )}
        {/* En el celular aparecen con la primera venta, para que los productos entren en la pantalla. */}
        <dl className={`grid grid-cols-3 overflow-hidden rounded-2xl bg-marino text-white ${v.hechas ? "" : "max-lg:hidden"}`}>
          <Numero titulo="Vendido hoy" valor={v.vendido} />
          <Numero titulo="Efectivo en caja" valor={v.efectivo} />
          <Numero titulo="Te deben" valor={v.deben} />
        </dl>
      </div>

      <div className="panel-claro caja mt-3 p-3 sm:p-5">
        <h3 className="text-lg font-extrabold">Mostrador</h3>
        <div className="mt-2 grid gap-5 lg:grid-cols-[1fr_21rem]">
          <div className="min-w-0">
            <label htmlFor="buscar-prueba" className="block text-xs text-(--t-suave)">
              Tocá un producto para sumarlo o buscalo
            </label>
            <input id="buscar-prueba" type="search" value={busca} onChange={(e) => setBusca(e.target.value)} autoComplete="off" placeholder="Nombre del producto…" className="campo mt-1 border-marino/20! text-base" />
            <p className="mt-3 mb-1.5 text-xs text-(--t-suave) max-sm:hidden">⚡ Lo que más vendés</p>
            <div role="group" aria-label="Lo que más vendés" className="grid grid-cols-4 gap-2 max-sm:hidden">
              {productos.slice(0, 4).map((p) => (
                <button
                  key={p.nombre}
                  type="button"
                  onClick={() => cambiar(p.i, 1)}
                  className={`flex min-w-0 flex-col justify-between gap-1 rounded-xl border px-3 py-2 text-left transition active:bg-naranja/15 ${p.lleva ? "border-naranja-vivo bg-naranja/10" : "border-marino/20 bg-white hover:bg-naranja/8"}`}
                >
                  <span className="text-xs font-semibold break-words">{p.nombre}</span>
                  <span className="flex w-full items-center justify-between gap-1 text-sm font-black whitespace-nowrap">
                    {plataExacta(p.precio)}
                    {p.lleva ? <span className="rounded-md bg-naranja-vivo px-1.5 text-xs text-white">{p.lleva}</span> : null}
                  </span>
                </button>
              ))}
            </div>
            <p className="mt-3 mb-1.5 text-xs text-(--t-suave)">
              {enLista.length === productos.length ? `${productos.length} productos` : `${enLista.length} de ${productos.length} productos`}
            </p>
            {enLista.length ? (
              <ul className="divide-y divide-(--t-borde) overflow-hidden rounded-2xl border border-(--t-borde) bg-white">
                {enLista.map((p) => {
                  const bajo = p.stock <= p.minimo;
                  return (
                    <li key={p.nombre}>
                      <button type="button" onClick={() => cambiar(p.i, 1)} className={`flex min-h-12 w-full items-center gap-2.5 px-3 py-2 text-left transition hover:bg-naranja/8 active:bg-naranja/15 ${p.lleva ? "bg-naranja/10" : ""}`}>
                        <span className="min-w-0 flex-1 text-sm font-semibold break-words">{p.nombre}</span>
                        <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${p.stock < 1 ? "bg-[#c92a2a]/12 text-[#c92a2a]" : bajo ? "bg-[#c2410c]/12 text-[#c2410c]" : "bg-marino/5 text-marino/70"}`}>
                          {p.stock < 1 ? "Sin stock" : `${bajo ? "Quedan" : "Stock"} ${p.stock}`}
                        </span>
                        <span className="min-w-16 shrink-0 text-right text-base font-black whitespace-nowrap">{plataExacta(p.precio)}</span>
                        <span aria-hidden className={`grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-sm font-black ${p.lleva ? "bg-naranja-vivo text-white" : "bg-marino/8"}`}>
                          {p.lleva || "+"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-2xl border border-(--t-borde) px-3 py-6 text-center text-sm text-(--t-suave)">No encontramos ese producto.</p>
            )}
            {/* En el celular el cobro queda abajo de los productos: este botón lleva, y se queda
                a la vista (arriba de la barra de navegación) mientras se eligen. */}
            {total ? (
              <button
                type="button"
                onClick={() => cobro.current?.scrollIntoView({ block: "start", behavior: suave() })}
                className="boton sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] mt-3 flex w-full items-center justify-between rounded-xl px-4 py-3.5 font-bold shadow-lg lg:hidden"
              >
                <span>Ver la venta</span>
                <span>{plataExacta(total)}</span>
              </button>
            ) : null}
          </div>

          <div ref={cobro} className="min-w-0 scroll-mt-[calc(var(--alto-encabezado)+0.75rem)] space-y-4">
            <div className="rounded-2xl border border-(--t-borde)">
              <p className="border-b border-(--t-borde) px-3 py-2 text-sm font-semibold">🧾 Venta actual</p>
              {lineas.length ? (
                <ul className="divide-y divide-(--t-borde)">
                  {lineas.map((l) => (
                    <li key={l.nombre} className="px-3 py-2">
                      <div className="flex items-start justify-between gap-2">
                        <p className="min-w-0 text-sm font-semibold">{l.nombre}</p>
                        <button type="button" onClick={() => cambiar(l.i, -l.cantidad)} aria-label={`Sacar ${l.nombre}`} className="-mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-lg text-(--t-tenue) hover:bg-(--t-capa-2)">
                          ✕
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <button type="button" onClick={() => cambiar(l.i, -1)} aria-label={`Uno menos de ${l.nombre}`} className="grid h-10 w-10 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
                          −
                        </button>
                        <span className="min-w-8 text-center text-sm font-semibold">{l.cantidad}</span>
                        <button type="button" onClick={() => cambiar(l.i, 1)} aria-label={`Uno más de ${l.nombre}`} className="grid h-10 w-10 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
                          +
                        </button>
                        <span className="ml-auto text-sm font-bold">{plataExacta(l.precio * l.cantidad)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-3 py-6 text-center text-sm text-(--t-suave)">Tocá un producto para empezar la venta.</p>
              )}
            </div>

            <div className="rounded-2xl bg-(--t-hundido) p-4">
              <p className="flex items-baseline justify-between">
                <span className="text-sm text-(--t-suave)">Total</span>
                <span className="text-3xl font-black">{plataExacta(total)}</span>
              </p>
              <p className="mt-3 text-xs text-(--t-suave)">¿Cómo pagó?</p>
              <div role="group" aria-label="Medio de pago" className="mt-1 grid grid-cols-3 gap-1.5">
                {OPCIONES.map((m) => (
                  <button
                    key={m.v}
                    type="button"
                    aria-pressed={medio === m.v}
                    onClick={() => setMedio(m.v)}
                    className={`min-h-11 rounded-xl border px-1 py-1.5 text-xs font-semibold transition ${medio === m.v ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
                  >
                    {m.t}
                  </button>
                ))}
              </div>

              {total && medio === "efectivo" ? (
                <div className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-xs">
                  <label htmlFor="paga-con-prueba">¿Con cuánto paga?</label>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    <input id="paga-con-prueba" value={pagaCon} onChange={(e) => setPagaCon(e.target.value.replace(/\D/g, "").slice(0, 8))} inputMode="numeric" autoComplete="off" placeholder="$" className="campo w-24! px-2 py-1.5 text-right text-base!" />
                    {[total, ...pagosSugeridos(total)].map((m) => (
                      <button key={m} type="button" aria-pressed={Number(pagaCon) === m} onClick={() => setPagaCon(String(m))} className="min-h-10 rounded-lg border border-(--t-borde) px-2.5 font-semibold aria-pressed:border-naranja-vivo aria-pressed:bg-naranja/15">
                        {m === total ? "Justo" : plataExacta(m)}
                      </button>
                    ))}
                  </div>
                  <p role="status" className={pagaCon ? "mt-2 text-base font-black" : ""}>
                    {!pagaCon ? null : vuelto == null ? `Faltan ${plataExacta(total - Number(pagaCon))}` : `Vuelto: ${plataExacta(vuelto)}`}
                  </p>
                </div>
              ) : null}
              {total && medio === "fiado" ? (
                <p className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-sm">
                  A la cuenta de <b>Marta G.</b> Ya debe {plataExacta(v.cliente)}. Con esta venta: <b>{plataExacta(v.cliente + total)}</b>.
                </p>
              ) : null}

              <button type="button" onClick={cobrar} disabled={!total || (medio === "efectivo" && !!pagaCon && vuelto == null)} className="boton mt-4 w-full rounded-xl py-3.5 text-base font-bold">
                {!total ? "Cobrar" : `${medio === "fiado" ? "Anotar a cuenta corriente" : "Cobrar"} ${plataExacta(total)}`}
              </button>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs text-marino/75">Es una versión simplificada. Los productos, precios, montos y nombres son inventados, y no se guarda nada.</p>
    </section>
  );
}

const suave = (): ScrollBehavior => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");

function ListaResumen({ r }: { r: Resumen }) {
  const plata = r.medio === "efectivo"
    ? [`Entraron ${plataExacta(r.total)} a la caja`, r.vuelto ? `Le diste ${plataExacta(r.vuelto)} de vuelto.` : "Al cerrar, contás y comparás."]
    : r.medio === "fiado"
      ? [`Marta ahora te debe ${plataExacta(r.debiaAntes + r.total)}`, `Antes debía ${plataExacta(r.debiaAntes)}. Chau cuaderno.`]
      : [`Anotaste ${plataExacta(r.total)} por ${POR[r.medio]}`, "No se mezcla con el efectivo de la caja."];
  const reponer = r.bajas.filter((b) => b.reponer).map((b) => b.nombre);
  const puntos = [
    plata,
    [
      "Bajó el stock",
      `${r.bajas.map((b) => `${b.nombre}: tenías ${b.antes}, ${b.ahora === 1 ? "queda" : "quedan"} ${b.ahora}`).join(". ")}.${reponer.length ? ` Hay que reponer: ${reponer.join(", ")}.` : ""}`,
    ],
    ["Tu página para los vecinos ya está al día", "Es el mismo stock: no cargás nada dos veces."],
  ];
  return (
    <ul className="mt-2 space-y-2.5">
      {puntos.map(([titulo, detalle]) => (
        <li key={titulo} className="flex gap-2.5">
          <svg viewBox="0 0 22 22" aria-hidden className="mt-0.5 h-5.5 w-5.5 shrink-0">
            <circle cx="11" cy="11" r="11" fill="#1d7a4f" />
            <path d="m6 11.5 3.4 3.4L16 8" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <div className="min-w-0">
            <p>{titulo}</p>
            <p className="text-sm text-marino/75">{detalle}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Un número que, cuando cambia, sube de a poco y se pinta de verde.
function Numero({ titulo, valor }: { titulo: string; valor: number }) {
  const [visto, setVisto] = useState(valor);
  const desde = useRef(valor);
  useEffect(() => {
    const inicio = desde.current;
    if (inicio === valor) return;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t0 = performance.now();
    let cuadro = requestAnimationFrame(function paso(t) {
      const k = quieto ? 1 : Math.max(0, Math.min(1, (t - t0) / 1400));
      const n = k < 1 ? Math.round((inicio + (valor - inicio) * (1 - (1 - k) ** 2)) / 100) * 100 : valor;
      desde.current = n;
      setVisto(n);
      if (k < 1) cuadro = requestAnimationFrame(paso);
    });
    return () => cancelAnimationFrame(cuadro);
  }, [valor]);
  return (
    <div className={`px-2.5 py-2 transition-colors duration-500 not-first:border-l not-first:border-white/20 sm:px-4 ${visto === valor ? "" : "bg-[#256c49]"}`}>
      <dt className="text-xs leading-tight text-white/85">{titulo}</dt>
      <dd className="mt-0.5 text-base font-extrabold whitespace-nowrap tabular-nums sm:text-xl">{plataExacta(visto)}</dd>
    </div>
  );
}

function Cliente() {
  return (
    <svg viewBox="0 0 44 44" aria-hidden className="h-11 w-11 shrink-0">
      <circle cx="22" cy="22" r="22" fill="#ff6b2c" />
      <path d="M7 38a15 13 0 0 1 30 0 22 22 0 0 1-30 0" fill="#14213d" />
      <circle cx="22" cy="17" r="8" fill="#ffd9b8" />
      <path d="M13 17a9 9 0 0 1 18-1c-5 0-8-1-10-4-1 3-4 5-8 5" fill="#4a2a1a" />
    </svg>
  );
}
