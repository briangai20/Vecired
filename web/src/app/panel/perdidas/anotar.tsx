"use client";

import { useState, useTransition } from "react";
import { registrarPerdida } from "@/app/panel/gestion-acciones";
import { ConVoz } from "@/components/con-voz";
import { BotonLector } from "@/components/gestion/lector-codigo";
import { useConCodigo } from "@/components/panel/codigo";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { buscarPorCodigo, type ProductoConteo } from "@/lib/panel/conteo";
import { TIPOS_PERDIDA, type TipoPerdida } from "@/lib/panel/perdidas";
import { filtrarCantidad, leerCantidad, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

// Anotar una rotura, robo, pérdida, vencido o algo que se usó en el local:
// se busca el producto (por nombre o con el código), cuántos y qué pasó.
export function AnotarPerdida({ productos }: { productos: ProductoConteo[] }) {
  const [busca, setBusca] = useState("");
  const [elegido, setElegido] = useState<ProductoConteo | null>(null);
  const [cantidad, setCantidad] = useState("1");
  const [tipo, setTipo] = useState<TipoPerdida | null>(null);
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const buscando = !elegido && !!normalizar(busca);
  const hallado = buscarCorrigiendo(productos, (p) => p.texto, busca);
  const encontrados = buscando ? hallado.lista.slice(0, 6) : [];
  const elegir = (p: ProductoConteo) => {
    setElegido(p);
    setBusca("");
    setAviso(null);
    setCantidad(vaSuelto(p.unidad) ? "" : "1");
  };

  function anotar() {
    if (!elegido) return setAviso({ ok: false, texto: "Elegí el producto." });
    if (!tipo) return setAviso({ ok: false, texto: "Elegí qué pasó." });
    const cant = leerCantidad(cantidad, elegido.unidad);
    if (!cant) return setAviso({ ok: false, texto: "Poné cuánto se perdió." });
    setAviso(null);
    empezar(async () => {
      const r = await conCodigo(() => registrarPerdida(elegido.id, cant, tipo, nota));
      if (r.error) return setAviso({ ok: false, texto: r.error });
      setAviso({
        ok: true,
        texto: `Anotado: −${textoCantidad(cant, elegido.unidad)} ${elegido.nombre} (${TIPOS_PERDIDA[tipo].t.toLowerCase()}).${r.stock != null ? ` Quedan ${textoCantidad(r.stock, elegido.unidad)}.` : ""}`,
      });
      setElegido(null);
      setCantidad("1");
      setTipo(null);
      setNota("");
    });
  }

  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-lg font-black">Anotar una pérdida</h2>
      <p className="mt-1 text-sm text-(--t-suave)">Algo que se rompió, se perdió, faltó, se venció o se usó en el local. Baja el stock y queda en el historial.</p>

      {elegido ? (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
          <span className="min-w-0">
            <b className="break-words">{elegido.nombre}</b>
            <span className="block text-xs text-(--t-suave)">{elegido.exacto ? `Hay ${textoCantidad(elegido.stock ?? 0, elegido.unidad)}` : "Sin cantidad exacta: queda anotada, pero no baja el stock"}</span>
          </span>
          <button type="button" onClick={() => setElegido(null)} className="shrink-0 text-xs underline">
            Cambiar
          </button>
        </div>
      ) : (
        <div className="mt-3">
          <div className="flex gap-2">
            <ConVoz className="min-w-0 flex-1">
              <input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  const p = buscarPorCodigo(productos, busca) ?? (encontrados.length === 1 && !hallado.aprox ? encontrados[0] : null);
                  if (p) elegir(p);
                }}
                placeholder="Producto o código"
                aria-label="Producto"
                className="campo pr-12"
              />
            </ConVoz>
            <BotonLector
              unaVez
              onCodigo={(c) => {
                const p = buscarPorCodigo(productos, c);
                if (!p) {
                  setAviso({ ok: false, texto: `El código ${c.trim()} no es de ningún producto.` });
                  return null;
                }
                elegir(p);
                return p.nombre;
              }}
              etiqueta="Buscar con la cámara"
              className="flex shrink-0 items-center gap-1.5 rounded-xl border border-(--t-borde) px-3 text-sm font-semibold hover:bg-(--t-capa-2)"
            />
          </div>
          {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="mt-1" /> : null}
          {encontrados.length ? (
            <ul className="mt-1 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
              {encontrados.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => elegir(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-(--t-capa-2)">
                    <span className="min-w-0 break-words">{p.nombre}</span>
                    <span className="shrink-0 text-xs text-(--t-tenue)">{p.exacto ? `hay ${textoCantidad(p.stock ?? 0, p.unidad)}` : ""}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : buscando ? (
            <p className="mt-1 text-xs text-(--t-tenue)">No encontramos ese producto.</p>
          ) : null}
        </div>
      )}

      <fieldset className="mt-4">
        <legend className="text-xs">Qué pasó</legend>
        <div className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-2 2xl:grid-cols-3">
          {(Object.keys(TIPOS_PERDIDA) as TipoPerdida[]).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tipo === t}
              onClick={() => setTipo(t)}
              className={`rounded-xl border px-3 py-2 text-left text-sm font-semibold ${tipo === t ? "border-naranja bg-naranja/10" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
            >
              <span aria-hidden>{TIPOS_PERDIDA[t].icono}</span> {TIPOS_PERDIDA[t].t}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr]">
        <label className="block text-xs">
          {vaSuelto(elegido?.unidad) ? `Cuánto (${UNIDADES[unidadDe(elegido?.unidad)].sufijo})` : "Cuántos"}
          <input value={cantidad} onChange={(e) => setCantidad(filtrarCantidad(e.target.value, elegido?.unidad))} inputMode={vaSuelto(elegido?.unidad) ? "decimal" : "numeric"} className="campo mt-1" />
        </label>
        <label className="block text-xs">
          Nota <span className="text-(--t-tenue)">(opcional)</span>
          <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: se cayó del estante" className="campo mt-1" />
        </label>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={anotar} disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? "Anotando…" : "Anotar pérdida"}
        </button>
        <span role="status" aria-live="polite" className="min-w-0 text-sm">
          {aviso ? <span className={`font-semibold break-words ${aviso.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>{aviso.ok ? "✔ " : "✖ "}{aviso.texto}</span> : null}
        </span>
      </div>
    </section>
  );
}
