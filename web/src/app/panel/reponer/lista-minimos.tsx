"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ConVoz } from "@/components/con-voz";
import { BotonVerMas } from "@/components/panel/ver-mas";
import { useConCodigo } from "@/components/panel/codigo";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { guardarCambiosReponer } from "../gestion-acciones";
import { ElegirProveedor, type Proveedor } from "./elegir-proveedor";
import { ajustar, textoCantidad, vaSuelto } from "@/lib/panel/peso";
import { sugerirNiveles, topeDe } from "@/lib/panel/reposicion";

type Fila = { id: number; nombre: string; unidad: string; stock: number; minimo: number | null; maximo: number | null; proveedor: number | null; vendido30?: number };
type Cambio = { minimo?: number | null; maximo?: number | null; proveedor?: number | null };

const POR_TANDA = 30;

// Todos los productos con cantidad exacta: mínimo, máximo (si lo usa) y proveedor. Los cambios
// quedan marcados y recién se guardan con "Guardar cambios" (o se descartan).
// Para muchos de una vez: tildarlos y elegir el proveedor o el mínimo arriba.
export function ListaMinimos({ productos, proveedores, conMaximo }: { productos: Fila[]; proveedores: Proveedor[]; conMaximo: boolean }) {
  const [busca, setBusca] = useState("");
  const [sinMinimo, setSinMinimo] = useState(false);
  const [sinProveedor, setSinProveedor] = useState(false);
  const [elegidos, setElegidos] = useState<Set<number>>(new Set());
  const [cambios, setCambios] = useState<Map<number, Cambio>>(new Map());
  const [minimoVarios, setMinimoVarios] = useState("");
  const [maximoVarios, setMaximoVarios] = useState("");
  const [cuantos, setCuantos] = useState(POR_TANDA);
  const [aviso, setAviso] = useState<{ ok?: string; error?: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const { lista, ...hallado } = useMemo(
    () => buscarCorrigiendo(productos.filter((p) => (!sinMinimo || p.minimo == null) && (!sinProveedor || p.proveedor == null)), (p) => p.nombre, busca),
    [busca, sinMinimo, sinProveedor, productos],
  );
  const visibles = lista.slice(0, cuantos);
  const tildados = productos.filter((p) => elegidos.has(p.id)).map((p) => p.id);
  const todosVisibles = visibles.length > 0 && visibles.every((p) => elegidos.has(p.id));
  const nombreDe = new Map(proveedores.map((p) => [p.id, p.nombre]));
  const conVentas = productos.some((p) => (p.vendido30 ?? 0) > 0);

  // Lo que se cambió y todavía no se guardó (sin contar lo que volvió a quedar igual).
  const original = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const pendientes = [...cambios.entries()]
    .map(([id, c]) => {
      const o = original.get(id);
      const limpio: Cambio = {};
      if ("minimo" in c && c.minimo !== o?.minimo) limpio.minimo = c.minimo;
      if ("maximo" in c && c.maximo !== o?.maximo) limpio.maximo = c.maximo;
      if ("proveedor" in c && c.proveedor !== o?.proveedor) limpio.proveedor = c.proveedor;
      return { id, ...limpio };
    })
    .filter((c) => "minimo" in c || "maximo" in c || "proveedor" in c);

  // Avisa antes de salir de la página con cambios sin guardar.
  useEffect(() => {
    if (!pendientes.length) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendientes.length]);

  function cambiar(ids: number[], c: Cambio) {
    setAviso(null);
    setCambios((m) => {
      const n = new Map(m);
      for (const id of ids) n.set(id, { ...n.get(id), ...c });
      return n;
    });
  }
  const valor = (p: Fila) => {
    const c = cambios.get(p.id);
    return { minimo: c && "minimo" in c ? c.minimo! : p.minimo, maximo: c && "maximo" in c ? c.maximo! : p.maximo, proveedor: c && "proveedor" in c ? c.proveedor! : p.proveedor };
  };

  // Un máximo que no supera al mínimo no sirve de tope.
  const alReves = (v: { minimo: number | null; maximo: number | null }) => conMaximo && v.maximo != null && topeDe(v.minimo, v.maximo) == null;

  // Mínimo = lo que vende en una semana; máximo = tres semanas (los elegidos, o los de la lista).
  function sugerir() {
    const base = (tildados.length ? productos.filter((p) => elegidos.has(p.id)) : lista).filter((p) => (p.vendido30 ?? 0) > 0);
    setAviso(base.length ? null : { error: "Esos productos no tuvieron ventas en los últimos 30 días." });
    setCambios((m) => {
      const n = new Map(m);
      for (const p of base) {
        const s = sugerirNiveles(p.vendido30 ?? 0, p.unidad);
        n.set(p.id, { ...n.get(p.id), minimo: s.minimo, ...(conMaximo ? { maximo: s.maximo } : {}) });
      }
      return n;
    });
  }

  function alternar(id: number) {
    setElegidos((e) => {
      const n = new Set(e);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function guardar() {
    if (!pendientes.length) return;
    const mal = pendientes.map((c) => original.get(c.id)).find((p) => p && alReves(valor(p)));
    if (mal) return setAviso({ error: `${mal.nombre}: el máximo tiene que ser más que el mínimo.` });
    empezar(async () => {
      try {
        const r = await conCodigo(() => guardarCambiosReponer(pendientes));
        if (r.error) setAviso({ error: r.error });
        else {
          setAviso({ ok: r.ok });
          setCambios(new Map());
          setElegidos(new Set());
        }
      } catch {
        setAviso({ error: "No se pudo guardar. Revisá la conexión y probá de nuevo." });
      }
    });
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ConVoz className="max-w-xs flex-1 basis-48">
          <input
            type="search"
            value={busca}
            onChange={(e) => {
              setBusca(e.target.value);
              setCuantos(POR_TANDA);
            }}
            placeholder="Buscar producto…"
            aria-label="Buscar producto"
            className="campo py-2 pr-12"
          />
        </ConVoz>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={sinProveedor} onChange={(e) => setSinProveedor(e.target.checked)} /> Sin proveedor
        </label>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={sinMinimo} onChange={(e) => setSinMinimo(e.target.checked)} /> Sin mínimo
        </label>
        {conVentas ? (
          <button
            type="button"
            onClick={sugerir}
            className="rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-semibold hover:bg-marino/5"
            title={`Mínimo = lo que vendés en una semana${conMaximo ? "; máximo = en tres semanas" : ""} (según los últimos 30 días)`}
          >
            ✨ Sugerir mínimos{conMaximo ? " y máximos" : ""} según ventas{tildados.length ? ` (${tildados.length} elegidos)` : ""}
          </button>
        ) : null}
      </div>

      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}

      {/* Asignar a varios: queda pegado arriba mientras se baja por la lista. */}
      <div className="sticky top-0 z-10 mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-white px-3 py-2 text-sm shadow-sm ring-1 ring-marino/10">
        <label className="flex items-center gap-2 font-semibold">
          <input
            type="checkbox"
            checked={todosVisibles}
            onChange={() =>
              setElegidos((e) => {
                const n = new Set(e);
                for (const p of todosVisibles ? visibles : lista) {
                  if (todosVisibles) n.delete(p.id);
                  else n.add(p.id);
                }
                return n;
              })
            }
            className="h-4 w-4 accent-[#c2410c]"
          />
          {tildados.length ? `${tildados.length} ${tildados.length === 1 ? "elegido" : "elegidos"}` : `Elegir todos (${lista.length})`}
        </label>
        {tildados.length ? (
          <>
            <span className="text-marino/70">Proveedor:</span>
            <ElegirProveedor key={`v${tildados.join(",")}`} productos={tildados} proveedores={proveedores} etiqueta="Proveedor de los productos elegidos" varios valor={null} alCambiar={(id) => id != null && cambiar(tildados, { proveedor: id })} />
            <span className="flex items-center gap-1">
              <span className="text-marino/70">Mínimo:</span>
              <input value={minimoVarios} onChange={(e) => setMinimoVarios(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder="—" aria-label="Mínimo para los elegidos" className="campo w-16 py-1.5" />
              <button type="button" disabled={!minimoVarios} onClick={() => cambiar(tildados, { minimo: Number(minimoVarios) })} className="rounded-lg border border-marino/20 px-2 py-1.5 text-xs font-semibold hover:bg-marino/5 disabled:opacity-40">
                Poner
              </button>
            </span>
            {conMaximo ? (
              <span className="flex items-center gap-1">
                <span className="text-marino/70">Máximo:</span>
                <input value={maximoVarios} onChange={(e) => setMaximoVarios(e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" placeholder="—" aria-label="Máximo para los elegidos" className="campo w-16 py-1.5" />
                <button type="button" onClick={() => cambiar(tildados, { maximo: maximoVarios ? Number(maximoVarios) : null })} className="rounded-lg border border-marino/20 px-2 py-1.5 text-xs font-semibold hover:bg-marino/5">
                  {maximoVarios ? "Poner" : "Sin tope"}
                </button>
              </span>
            ) : null}
            <button type="button" onClick={() => setElegidos(new Set())} className="text-xs underline">
              Ninguno
            </button>
          </>
        ) : (
          <span className="text-xs text-marino/60">Tildá varios productos para ponerles el mismo proveedor{conMaximo ? ", mínimo o máximo" : " o el mismo mínimo"} de una vez.</span>
        )}
      </div>

      <ul className="mt-2 divide-y divide-marino/10">
        {visibles.map((p) => {
          const v = valor(p);
          return (
            <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-2 text-sm">
              <input type="checkbox" checked={elegidos.has(p.id)} onChange={() => alternar(p.id)} aria-label={`Elegir ${p.nombre}`} className="h-4 w-4 shrink-0 accent-[#c2410c]" />
              <span className="min-w-0 flex-1 basis-40">
                <span className="block truncate font-semibold">{p.nombre}</span>
                <span className="text-xs text-marino/60">
                  Hay {textoCantidad(p.stock, p.unidad)}
                  {p.vendido30 ? ` · vendiste ${textoCantidad(p.vendido30, p.unidad)} en 30 días` : ""}
                  {p.proveedor != null && nombreDe.has(p.proveedor) ? ` · ${nombreDe.get(p.proveedor)}` : ""}
                </span>
                {alReves(v) ? <span className="block text-xs font-semibold text-[#b42318]">El máximo tiene que ser más que el mínimo: así no se usa.</span> : null}
              </span>
              <label className="flex items-center gap-1 text-xs">
                Mínimo
                <input
                  type="number"
                  inputMode={vaSuelto(p.unidad) ? "decimal" : "numeric"}
                  step={vaSuelto(p.unidad) ? 0.5 : 1}
                  min={0}
                  max={99999}
                  value={v.minimo ?? ""}
                  onChange={(e) => cambiar([p.id], { minimo: e.target.value === "" ? null : Math.max(0, ajustar(Number(e.target.value), p.unidad)) })}
                  placeholder="—"
                  aria-label={`Mínimo de ${p.nombre}`}
                  className={`campo w-20 py-1.5 ${v.minimo !== p.minimo ? "ring-2 ring-naranja-vivo" : ""}`}
                />
              </label>
              {conMaximo ? (
                <label className="flex items-center gap-1 text-xs">
                  Máximo
                  <input
                    type="number"
                    inputMode={vaSuelto(p.unidad) ? "decimal" : "numeric"}
                    step={vaSuelto(p.unidad) ? 0.5 : 1}
                    min={0}
                    max={99999}
                    value={v.maximo ?? ""}
                    onChange={(e) => cambiar([p.id], { maximo: e.target.value === "" ? null : Math.max(0, ajustar(Number(e.target.value), p.unidad)) })}
                    placeholder="—"
                    aria-label={`Máximo de ${p.nombre}`}
                    className={`campo w-20 py-1.5 ${v.maximo !== p.maximo ? "ring-2 ring-naranja-vivo" : ""}`}
                  />
                </label>
              ) : null}
              <ElegirProveedor productos={[p.id]} actual={p.proveedor} valor={v.proveedor} alCambiar={(id) => cambiar([p.id], { proveedor: id })} proveedores={proveedores} etiqueta={`Proveedor de ${p.nombre}`} />
            </li>
          );
        })}
      </ul>
      {lista.length > cuantos ? <BotonVerMas faltan={lista.length - cuantos} alTocar={() => setCuantos((n) => n + POR_TANDA)} /> : null}
      {!lista.length ? <p className="mt-2 text-sm text-marino/60">No hay productos con esa búsqueda.</p> : null}

      {/* Guardar o descartar: el comerciante da el último OK. */}
      {pendientes.length || aviso ? (
        <div className="sticky bottom-20 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-2xl bg-marino px-4 py-3 text-sm text-white shadow-xl lg:bottom-4">
          {pendientes.length ? (
            <>
              <span className="flex-1 basis-40 font-semibold">
                {pendientes.length} {pendientes.length === 1 ? "cambio sin guardar" : "cambios sin guardar"}
              </span>
              <button type="button" onClick={() => setCambios(new Map())} disabled={guardando} className="rounded-xl border border-white/40 px-3 py-2 font-semibold hover:bg-white/10">
                Descartar
              </button>
              <button type="button" onClick={guardar} disabled={guardando} className="boton rounded-xl px-4 py-2 font-bold">
                {guardando ? "Guardando…" : "Guardar cambios"}
              </button>
            </>
          ) : null}
          {aviso?.ok ? <span className="font-semibold">✓ {aviso.ok}</span> : null}
          {aviso?.error ? <span role="alert" className="font-semibold text-[#ffb4b4]">{aviso.error}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
