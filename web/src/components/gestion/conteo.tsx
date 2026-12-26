"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { useConCodigo } from "@/components/panel/codigo";
import { aplicarConteo } from "@/app/panel/gestion-acciones";
import { buscarPorCodigo, DE_HOY, filasConteo, resumenConteo, SIN_UBICACION, sinContar, TODO, type ProductoConteo } from "@/lib/panel/conteo";
import { textoMotivo, type Propuesto } from "@/lib/panel/conteo-diario";
import { cantidadDeEtiqueta, leerEtiqueta, productoDeEtiqueta, type FormatoBalanza } from "@/lib/panel/balanza";
import { BotonLector, type RespuestaLector } from "./lector-codigo";
import { ajustar, redondear3, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";

type Guardado = { alcance: string; contados: Record<number, number>; orden: number[]; cero: boolean };
const VACIO: Guardado = { alcance: TODO, contados: {}, orden: [], cero: false };

// Conteo de stock con la cámara o el lector de códigos. Lo contado se guarda
// en este equipo mientras tanto (si se cierra la página, no se pierde).
export function Conteo({ comercioId, productos, propuestos = [], balanza = [] }: { comercioId: number; productos: ProductoConteo[]; propuestos?: Propuesto[]; balanza?: FormatoBalanza[] }) {
  const clave = `vecired:conteo:${comercioId}`;
  const claveCuantos = `vecired:conteo-hoy:${comercioId}`;
  const [cuantos, setCuantos] = useState(5);
  useEffect(() => {
    const n = Number(localStorage.getItem(claveCuantos));
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if ([5, 10, 20].includes(n)) setCuantos(n);
  }, [claveCuantos]);
  const deHoyLista = useMemo(() => propuestos.filter((x) => productos.some((p) => p.id === x.id)).slice(0, cuantos), [propuestos, productos, cuantos]);
  const deHoy = useMemo(() => new Set(deHoyLista.map((x) => x.id)), [deHoyLista]);
  const [g, setG] = useState<Guardado>(VACIO);
  const [listo, setListo] = useState(false);
  const [busca, setBusca] = useState("");
  const [porLectura, setPorLectura] = useState("1");
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [revisar, setRevisar] = useState(false);
  const [verFaltan, setVerFaltan] = useState(false);
  const [aplicando, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const campo = useRef<HTMLInputElement>(null);

  // Lo que había quedado a medio contar en este equipo.
  useEffect(() => {
    try {
      const x = JSON.parse(localStorage.getItem(clave) ?? "null") as Guardado | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (x && typeof x.contados === "object") setG({ ...VACIO, ...x });
    } catch {}
    setListo(true);
  }, [clave]);
  useEffect(() => {
    if (!listo) return;
    if (Object.keys(g.contados).length || g.alcance !== TODO) localStorage.setItem(clave, JSON.stringify(g));
    else localStorage.removeItem(clave);
  }, [g, listo, clave]);

  // El cursor arranca en el buscador (para el lector de códigos), pero sin
  // bajar la pantalla: arriba están los productos para contar hoy.
  useEffect(() => {
    campo.current?.focus({ preventScroll: true });
  }, []);

  const ubicaciones = useMemo(
    () => [...new Set(productos.map((p) => p.ubicacion?.trim()).filter((u): u is string => !!u))].sort((a, b) => a.localeCompare(b, "es", { numeric: true })),
    [productos],
  );
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const n = Math.max(1, Math.min(9999, Math.round(Number(porLectura) || 1)));

  function sumar(p: ProductoConteo, cuanto: number) {
    setG((x) => ({
      ...x,
      contados: { ...x.contados, [p.id]: Math.max(0, redondear3((x.contados[p.id] ?? 0) + cuanto)) },
      orden: [p.id, ...x.orden.filter((i) => i !== p.id)],
    }));
  }
  function fijar(p: ProductoConteo, valor: number) {
    setG((x) => ({ ...x, contados: { ...x.contados, [p.id]: Math.max(0, Math.min(999999, ajustar(valor, p.unidad) || 0)) } }));
  }
  function quitar(id: number) {
    setG((x) => {
      const contados = { ...x.contados };
      delete contados[id];
      return { ...x, contados, orden: x.orden.filter((i) => i !== id) };
    });
  }

  // Lo que va por peso no se cuenta de a uno: se pone cuánto hay.
  const [pesar, setPesar] = useState<{ p: ProductoConteo; cuanto: number } | null>(null);
  function elegir(p: ProductoConteo) {
    if (vaSuelto(p.unidad)) {
      setAviso(null);
      return setPesar({ p, cuanto: 0 });
    }
    sumar(p, n);
    setAviso({ tono: "bien", texto: `+${n} ${p.nombre}` });
  }

  // Lo que lee la cámara o el lector (que escribe el código y aprieta Enter).
  function leer(codigo: string): RespuestaLector {
    const p = buscarPorCodigo(productos, codigo);
    // Lo que ya está pesado y etiquetado: suma lo que dice la etiqueta de la balanza.
    const etiqueta = p ? null : leerEtiqueta(codigo, balanza);
    if (etiqueta) {
      const suyo = productoDeEtiqueta(productos, etiqueta);
      const r = suyo ? cantidadDeEtiqueta(etiqueta, suyo) : { error: `Ningún producto tiene el número ${etiqueta.producto} de la balanza: ponéselo en Código, en Productos y stock.` };
      if (!suyo || "error" in r) {
        const error = "error" in r ? r.error : "";
        setAviso({ tono: "mal", texto: error });
        return { error };
      }
      sumar(suyo, r.cantidad);
      const que = textoCantidad(r.cantidad, suyo.unidad);
      setAviso({ tono: "bien", texto: `+${que} ${suyo.nombre} (llevás ${textoCantidad((g.contados[suyo.id] ?? 0) + r.cantidad, suyo.unidad)})` });
      return `${que} de ${suyo.nombre}`;
    }
    if (!p) {
      setAviso({ tono: "mal", texto: `El código ${codigo.trim()} no es de ningún producto. Buscalo por nombre y sumalo a mano.` });
      return null;
    }
    if (vaSuelto(p.unidad)) {
      setPesar({ p, cuanto: 0 });
      setAviso(null);
      return `${p.nombre}: poné cuánto hay`;
    }
    sumar(p, n);
    setAviso({ tono: "bien", texto: `+${n} ${p.nombre} (llevás ${(g.contados[p.id] ?? 0) + n})` });
    return p.nombre;
  }

  const hallado = buscarCorrigiendo(productos, (p) => p.texto, busca);
  const encontrados = normalizar(busca) ? hallado.lista.slice(0, 8) : [];
  const contados = g.orden.map((id) => porId.get(id)).filter((p): p is ProductoConteo => !!p && g.contados[p.id] != null);
  const faltan = sinContar(productos, g.contados, g.alcance, deHoy);
  const filas = filasConteo(productos, g.contados, g.alcance, g.cero, deHoy);
  const resumen = resumenConteo(filas);

  function aplicar() {
    setAviso(null);
    empezar(async () => {
      try {
        const r = await conCodigo(() => aplicarConteo(filas.map((f) => ({ producto: f.producto.id, cantidad: f.contado }))));
        if (r.error) return setAviso({ tono: "mal", texto: r.error });
        setG(VACIO);
        setRevisar(false);
        setAviso({
          tono: "bien",
          texto: `Conteo aplicado: ${r.cambiados ?? 0} ${r.cambiados === 1 ? "producto cambió" : "productos cambiaron"} y ${r.iguales ?? 0} ${r.iguales === 1 ? "quedó confirmado" : "quedaron confirmados"}. Queda en el Historial de stock como “Conteo”.`,
        });
      } catch {
        setAviso({ tono: "mal", texto: "No pudimos aplicar el conteo. Revisá la conexión y probá de nuevo: lo contado sigue guardado." });
      }
    });
  }

  const nombreAlcance = g.alcance === TODO ? "todo el local" : g.alcance === DE_HOY ? "los de hoy" : g.alcance === SIN_UBICACION ? "lo que no tiene ubicación" : g.alcance;
  const hechosHoy = deHoyLista.filter((x) => x.hoy).length;

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_24rem]">
      <div className="space-y-4">
        {deHoyLista.length ? (
          <section className={`caja p-4 sm:p-5 ${hechosHoy < deHoyLista.length ? "border-l-4 border-naranja" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-lg font-black">
                  Para contar hoy{" "}
                  <span className="text-sm font-semibold text-(--t-suave)">
                    · {hechosHoy} de {deHoyLista.length}
                  </span>
                </h2>
                <p className="text-sm text-(--t-suave)">Contar unos pocos cada día mantiene el stock al día sin cerrar el local para contar todo.</p>
              </div>
              <label className="flex items-center gap-1.5 text-xs">
                Por día
                <select
                  value={cuantos}
                  onChange={(e) => {
                    setCuantos(Number(e.target.value));
                    localStorage.setItem(claveCuantos, e.target.value);
                  }}
                  className="campo w-auto py-1"
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                </select>
              </label>
            </div>
            <ul className="mt-3 divide-y divide-(--t-borde) text-sm">
              {deHoyLista.map((x) => {
                const p = porId.get(x.id)!;
                const contadoAhora = g.contados[x.id] != null;
                return (
                  <li key={x.id} className="flex items-center gap-2 py-1.5">
                    <span aria-hidden className={`grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs ${x.hoy ? "bg-[#15803d] text-white" : contadoAhora ? "bg-[#15803d]/20 text-[#15803d]" : "border border-(--t-borde)"}`}>
                      {x.hoy || contadoAhora ? "✓" : ""}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`font-semibold break-words ${x.hoy ? "text-(--t-suave) line-through" : ""}`}>{p.nombre}</span>
                      <span className="block text-xs text-(--t-tenue)">
                        {x.hoy ? "Contado hoy" : contadoAhora ? `Llevás ${g.contados[x.id]} · falta aplicar el conteo` : textoMotivo(x.motivo, x.dias)}
                        {p.ubicacion ? ` · 📍 ${p.ubicacion}` : ""}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            {hechosHoy < deHoyLista.length ? (
              g.alcance === DE_HOY ? (
                <p className="mt-3 text-sm font-semibold text-[#15803d]">Contando los de hoy: pasá sus códigos o buscalos por nombre abajo.</p>
              ) : (
                <button type="button" onClick={() => setG((x) => ({ ...x, alcance: DE_HOY }))} className="boton mt-3 rounded-xl px-4 py-2 text-sm font-semibold">
                  Contar los de hoy
                </button>
              )
            ) : (
              <p className="mt-3 text-sm font-semibold text-[#15803d]">✔ Listo por hoy. Mañana te proponemos otros.</p>
            )}
          </section>
        ) : null}
        <section className="caja p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <label className="block text-xs">
              Qué vas a contar
              <select value={g.alcance} onChange={(e) => setG((x) => ({ ...x, alcance: e.target.value }))} className="campo mt-1">
                <option value={TODO}>Todo el local</option>
                {deHoyLista.length ? <option value={DE_HOY}>Los {deHoyLista.length} de hoy</option> : null}
                {ubicaciones.map((u) => (
                  <option key={u} value={u}>
                    📍 {u}
                  </option>
                ))}
                {ubicaciones.length ? <option value={SIN_UBICACION}>Lo que no tiene ubicación</option> : null}
              </select>
            </label>
            <label className="block text-xs">
              Cada lectura suma
              <input value={porLectura} onChange={(e) => setPorLectura(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" className="campo mt-1" aria-describedby="ayuda-lectura" />
            </label>
          </div>
          <p id="ayuda-lectura" className="mt-1 text-xs text-(--t-tenue)">
            Por ejemplo, 12 si leés el código de una caja cerrada de 12.
          </p>

          <form
            className="mt-4 flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const t = busca.trim();
              if (!t) return;
              // Solo números (o un código con guiones): lo escribió el lector.
              if (/^[\d\s-]{4,}$/.test(t) || buscarPorCodigo(productos, t)) {
                leer(t);
                setBusca("");
              } else if (encontrados.length === 1 && !hallado.aprox) {
                elegir(encontrados[0]);
                setBusca("");
              }
            }}
          >
            <ConVoz className="min-w-0 flex-1">
              <input
                ref={campo}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                enterKeyHint="go"
                placeholder="Leé el código o buscá por nombre"
                aria-label="Código o nombre del producto"
                className="campo pr-12"
              />
            </ConVoz>
            <BotonLector onCodigo={leer} etiqueta="Contar con la cámara" className="flex shrink-0 items-center gap-1.5 rounded-xl border border-(--t-borde) px-3 text-sm font-semibold hover:bg-(--t-capa-2)" />
          </form>
          {pesar ? (
            <form
              key={pesar.p.id}
              className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-naranja bg-naranja/10 p-3 text-sm"
              onSubmit={(e) => {
                e.preventDefault();
                if (!pesar.cuanto) return;
                sumar(pesar.p, pesar.cuanto);
                setAviso({ tono: "bien", texto: `+${textoCantidad(pesar.cuanto, pesar.p.unidad)} ${pesar.p.nombre}` });
                setPesar(null);
                campo.current?.focus();
              }}
            >
              <span className="min-w-0 flex-1 basis-40 font-semibold break-words">
                {UNIDADES[unidadDe(pesar.p.unidad)].pregunta} {pesar.p.nombre}
              </span>
              <CampoCantidad autoFocus valor={pesar.cuanto} alCambiar={(cuanto) => setPesar({ ...pesar, cuanto })} unidad={pesar.p.unidad} cero vacio placeholder="0,000" aria-label={`Cuánto hay de ${pesar.p.nombre}`} className="campo w-24 py-1.5 text-right font-bold" />
              <button disabled={!pesar.cuanto} className="boton rounded-xl px-3 py-2 text-sm font-semibold disabled:opacity-50">
                Sumar
              </button>
              <button type="button" onClick={() => setPesar(null)} className="text-xs underline">
                Cancelar
              </button>
            </form>
          ) : null}
          {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
          {encontrados.length ? (
            <ul className="mt-2 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde)">
              {encontrados.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      elegir(p);
                      setBusca("");
                      if (!vaSuelto(p.unidad)) campo.current?.focus();
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-naranja/8"
                  >
                    <span className="min-w-0 break-words">
                      {p.nombre}
                      {p.ubicacion ? <span className="text-xs text-(--t-suave)"> · 📍 {p.ubicacion}</span> : null}
                    </span>
                    <span className="shrink-0 font-bold">{vaSuelto(p.unidad) ? "pesar" : `+${n}`}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {aviso ? (
            <p role={aviso.tono === "mal" ? "alert" : "status"} className={`mt-3 rounded-xl border-l-4 px-3 py-2 text-sm ${aviso.tono === "mal" ? "border-[#b42318] bg-[#b42318]/10" : "border-[#15803d] bg-[#15803d]/10"}`}>
              {aviso.texto}
            </p>
          ) : null}
        </section>

        <section className="caja p-4 sm:p-5">
          <h2 className="text-lg font-black">Contado ({contados.length})</h2>
          {!contados.length ? (
            <p className="mt-1 text-sm text-(--t-suave)">Todavía no contaste nada. Lo que vayas leyendo aparece acá, lo último arriba.</p>
          ) : (
            <ul className="mt-2 divide-y divide-(--t-borde)">
              {contados.map((p) => {
                const c = g.contados[p.id];
                const dif = p.exacto ? redondear3(c - (p.stock ?? 0)) : null;
                return (
                  <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2.5">
                    <div className="min-w-0 flex-1 basis-48">
                      <p className="text-sm font-semibold break-words">{p.nombre}</p>
                      <p className="text-xs text-(--t-suave)">
                        {p.ubicacion ? `📍 ${p.ubicacion} · ` : ""}
                        {p.exacto ? `Sistema: ${textoCantidad(p.stock ?? 0, p.unidad)}` : "Sin cantidad exacta"}
                        {dif == null ? " · pasa a tener cantidad" : dif === 0 ? " · ✔ igual" : ` · ${dif > 0 ? `sobran ${textoCantidad(dif, p.unidad)}` : `faltan ${textoCantidad(-dif, p.unidad)}`}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      {vaSuelto(p.unidad) ? null : (
                        <button type="button" onClick={() => sumar(p, -1)} aria-label={`Restar uno a ${p.nombre}`} className="grid h-9 w-9 place-items-center rounded-lg border border-(--t-borde) text-lg font-bold">
                          −
                        </button>
                      )}
                      <CampoCantidad
                        valor={c}
                        alCambiar={(x) => fijar(p, x)}
                        unidad={p.unidad}
                        max={999999}
                        cero
                        aria-label={`Cantidad contada de ${p.nombre}`}
                        className={`campo h-9 px-1 text-center font-bold ${vaSuelto(p.unidad) ? "w-20" : "w-16"}`}
                      />
                      {vaSuelto(p.unidad) ? null : (
                        <button type="button" onClick={() => sumar(p, 1)} aria-label={`Sumar uno a ${p.nombre}`} className="grid h-9 w-9 place-items-center rounded-lg border border-(--t-borde) text-lg font-bold">
                          +
                        </button>
                      )}
                      <button type="button" onClick={() => quitar(p.id)} className="ml-1 text-xs text-(--t-suave) underline">
                        Sacar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <section className="caja p-4 sm:p-5">
          <h2 className="text-lg font-black">Resultado</h2>
          <p className="mt-1 text-sm text-(--t-suave)">Contando {nombreAlcance}.</p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl bg-(--t-capa) p-2.5">
              <dt className="text-xs text-(--t-suave)">Iguales</dt>
              <dd className="text-xl font-black">{resumen.iguales}</dd>
            </div>
            <div className="rounded-xl bg-(--t-capa) p-2.5">
              <dt className="text-xs text-(--t-suave)">Con diferencia</dt>
              <dd className="text-xl font-black">{resumen.cambian}</dd>
            </div>
            <div className="rounded-xl bg-(--t-capa) p-2.5">
              <dt className="text-xs text-(--t-suave)">Faltan (hay menos)</dt>
              <dd className="text-xl font-black">{resumen.faltan}</dd>
            </div>
            <div className="rounded-xl bg-(--t-capa) p-2.5">
              <dt className="text-xs text-(--t-suave)">Sobran (hay más)</dt>
              <dd className="text-xl font-black">{resumen.sobran}</dd>
            </div>
          </dl>

          <div className="mt-3 text-sm">
            <button type="button" onClick={() => setVerFaltan((v) => !v)} className="text-left underline" aria-expanded={verFaltan}>
              Sin contar en {nombreAlcance}: {faltan.length} {faltan.length === 1 ? "producto" : "productos"}
            </button>
            {verFaltan && faltan.length ? (
              <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto text-xs">
                {faltan.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 break-words">
                      {p.nombre} {p.exacto ? <span className="text-(--t-suave)">({textoCantidad(p.stock ?? 0, p.unidad)})</span> : null}
                    </span>
                    <button type="button" onClick={() => fijar(p, 0)} className="shrink-0 underline">
                      No hay
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            <label className="mt-3 flex items-start gap-2">
              <input type="checkbox" checked={g.cero} onChange={(e) => setG((x) => ({ ...x, cero: e.target.checked }))} className="mt-0.5 h-4 w-4 accent-[#d9480f]" />
              <span>Lo que no conté de {nombreAlcance} no está: dejarlo en 0</span>
            </label>
          </div>

          {revisar ? (
            <div className="mt-4 rounded-xl border border-(--t-borde) p-3 text-sm">
              <p className="font-bold">¿Aplicar el conteo?</p>
              <p className="mt-1">
                Cambia el stock de {resumen.cambian} {resumen.cambian === 1 ? "producto" : "productos"} y confirma {resumen.iguales}. Queda anotado en el Historial de stock.
              </p>
              <ul className="mt-2 max-h-48 space-y-0.5 overflow-y-auto text-xs">
                {filas
                  .filter((f) => f.diferencia !== 0)
                  .map((f) => (
                    <li key={f.producto.id} className="break-words">
                      {f.producto.nombre}: {f.sistema == null ? "sin cantidad" : textoCantidad(f.sistema)} → <b>{textoCantidad(f.contado, f.producto.unidad)}</b>
                    </li>
                  ))}
              </ul>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={aplicar} disabled={aplicando} className="boton rounded-xl px-4 py-2 font-bold">
                  {aplicando ? "Aplicando…" : "Sí, aplicar"}
                </button>
                <button type="button" onClick={() => setRevisar(false)} className="rounded-xl border border-(--t-borde) px-4 py-2">
                  Seguir contando
                </button>
              </div>
            </div>
          ) : (
            <button type="button" onClick={() => setRevisar(true)} disabled={!filas.length} className="boton mt-4 w-full rounded-xl py-3 text-base font-bold">
              Revisar y aplicar
            </button>
          )}
          {Object.keys(g.contados).length ? (
            <button
              type="button"
              onClick={() => {
                if (confirm("¿Borrar todo lo contado y empezar de nuevo?")) {
                  setG(VACIO);
                  setRevisar(false);
                  setAviso(null);
                }
              }}
              className="mt-2 w-full text-xs text-(--t-suave) underline"
            >
              Empezar de nuevo
            </button>
          ) : null}
          <p className="mt-2 text-xs text-(--t-tenue)">Lo contado queda guardado en este equipo hasta que lo apliques.</p>
        </section>
      </aside>
    </div>
  );
}
