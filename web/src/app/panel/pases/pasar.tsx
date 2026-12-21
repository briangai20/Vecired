"use client";

import { useState, useTransition } from "react";
import { pasarMercaderia } from "@/app/panel/gestion-acciones";
import { BotonLector } from "@/components/gestion/lector-codigo";
import { useConCodigo } from "@/components/panel/codigo";
import { coincideExacto, palabrasBuscadas } from "@/lib/busqueda";
import { buscarPorCodigo, type ProductoConteo } from "@/lib/panel/conteo";
import { faltaStock, sumarAlPase, type ItemPase } from "@/lib/panel/sucursales";

// Armar un pase: a qué local, qué productos y cuántos de cada uno.
export function PasarMercaderia({ productos, destinos, origen }: { productos: ProductoConteo[]; destinos: { id: number; nombre: string; direccion: string }[]; origen: string }) {
  const [destino, setDestino] = useState(destinos.length === 1 ? destinos[0].id : 0);
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<ItemPase[]>([]);
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pasando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const palabras = palabrasBuscadas(busca);
  const encontrados = palabras.length ? productos.filter((p) => coincideExacto(p.texto, palabras)).slice(0, 6) : [];
  const sumar = (p: ProductoConteo) => {
    setLista((l) => sumarAlPase(l, { producto: p.id, nombre: p.nombre, cantidad: 1, stock: p.exacto ? (p.stock ?? 0) : null }));
    setBusca("");
    setAviso(null);
  };
  const cambiar = (producto: number, cantidad: number) => setLista((l) => l.map((x) => (x.producto === producto ? { ...x, cantidad } : x)));
  const sacar = (producto: number) => setLista((l) => l.filter((x) => x.producto !== producto));
  const unidades = lista.reduce((t, x) => t + x.cantidad, 0);
  const faltan = lista.filter(faltaStock);

  function pasar() {
    if (!destino) return setAviso({ ok: false, texto: "Elegí a qué local va." });
    if (!lista.length) return setAviso({ ok: false, texto: "Sumá al menos un producto." });
    if (lista.some((x) => !x.cantidad)) return setAviso({ ok: false, texto: "Revisá las cantidades: hay alguna en cero." });
    if (faltan.length) return setAviso({ ok: false, texto: `No hay tanto de ${faltan.map((x) => x.nombre).join(", ")}. Corregí la cantidad.` });
    setAviso(null);
    empezar(async () => {
      const r = await conCodigo(() => pasarMercaderia(destino, lista.map((x) => ({ producto: x.producto, cantidad: x.cantidad })), nota));
      if (r.error) return setAviso({ ok: false, texto: r.error });
      const a = destinos.find((d) => d.id === destino)?.nombre ?? "el otro local";
      setAviso({ ok: true, texto: `Pasaste ${r.unidades} ${r.unidades === 1 ? "unidad" : "unidades"} a ${a}. Ya bajó el stock acá y subió allá.` });
      setLista([]);
      setNota("");
    });
  }

  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-lg font-black">Pasar mercadería</h2>
      <p className="mt-1 text-sm text-(--t-suave)">
        Sale de <b>{origen}</b>. Si el otro local no tiene el producto, lo creamos con el mismo precio y costo.
      </p>

      <label className="mt-3 block text-xs">
        A qué local va
        <select value={destino} onChange={(e) => setDestino(Number(e.target.value))} className="campo mt-1">
          {destinos.length > 1 ? <option value={0}>Elegí el local…</option> : null}
          {destinos.map((d) => (
            <option key={d.id} value={d.id}>
              {d.nombre} · {d.direccion}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-3">
        <div className="flex gap-2">
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              const p = buscarPorCodigo(productos, busca) ?? (encontrados.length === 1 ? encontrados[0] : null);
              if (p) sumar(p);
            }}
            placeholder="Producto o código"
            aria-label="Sumar producto"
            className="campo min-w-0 flex-1"
          />
          <BotonLector
            onCodigo={(c) => {
              const p = buscarPorCodigo(productos, c);
              if (!p) return null;
              sumar(p);
              return p.nombre;
            }}
            etiqueta="Sumar con la cámara"
            className="flex shrink-0 items-center gap-1.5 rounded-xl border border-(--t-borde) px-3 text-sm font-semibold hover:bg-(--t-capa-2)"
          />
        </div>
        {encontrados.length ? (
          <ul className="mt-1 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
            {encontrados.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => sumar(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-(--t-capa-2)">
                  <span className="min-w-0 break-words">{p.nombre}</span>
                  <span className="shrink-0 text-xs text-(--t-tenue)">{p.exacto ? `hay ${p.stock ?? 0}` : "sin cantidad"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : palabras.length ? (
          <p className="mt-1 text-xs text-(--t-tenue)">No encontramos ese producto.</p>
        ) : null}
      </div>

      {lista.length ? (
        <ul className="mt-3 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
          {lista.map((x) => (
            <li key={x.producto} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block break-words">{x.nombre}</span>
                <span className={`block text-xs ${faltaStock(x) ? "font-semibold text-[#b42318]" : "text-(--t-tenue)"}`}>
                  {x.stock == null ? "sin cantidad exacta" : faltaStock(x) ? `Solo hay ${x.stock}` : `hay ${x.stock}`}
                </span>
              </span>
              <input
                value={x.cantidad || ""}
                onChange={(e) => cambiar(x.producto, Number(e.target.value.replace(/\D/g, "").slice(0, 5)) || 0)}
                inputMode="numeric"
                aria-label={`Cuántos de ${x.nombre}`}
                className="campo w-16 text-center"
              />
              <button type="button" onClick={() => sacar(x.producto)} aria-label={`Sacar ${x.nombre}`} className="shrink-0 rounded-lg px-2 py-1 text-(--t-suave) hover:bg-(--t-capa-2)">
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-(--t-capa) px-3 py-3 text-center text-sm text-(--t-suave)">Buscá los productos que vas a mandar.</p>
      )}

      <label className="mt-3 block text-xs">
        Nota <span className="text-(--t-tenue)">(opcional)</span>
        <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: lo lleva Juan el martes" className="campo mt-1" />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={pasar} disabled={pasando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {pasando ? "Pasando…" : unidades ? `Pasar ${unidades} ${unidades === 1 ? "unidad" : "unidades"}` : "Pasar"}
        </button>
        <span role="status" aria-live="polite" className="min-w-0 text-sm">
          {aviso ? <span className={`font-semibold break-words ${aviso.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>{aviso.ok ? "✔ " : "✖ "}{aviso.texto}</span> : null}
        </span>
      </div>
    </section>
  );
}
