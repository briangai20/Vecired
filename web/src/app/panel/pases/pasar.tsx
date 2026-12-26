"use client";

import { useState, useTransition } from "react";
import { enviarMercaderia, pedirMercaderia } from "@/app/panel/gestion-acciones";
import { ConVoz } from "@/components/con-voz";
import { BotonLector } from "@/components/gestion/lector-codigo";
import { useConCodigo } from "@/components/panel/codigo";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { buscarPorCodigo, type ProductoConteo } from "@/lib/panel/conteo";
import { faltaStock, nombreLocal, sumarAlPase, type ItemPase } from "@/lib/panel/sucursales";
import { sumarCantidades, textoCantidad } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";

type Sucursal = { id: number; nombre: string; direccion: string };

// Pedirle mercadería a otra sucursal (la manda la gente de allá) o mandarle
// mercadería de acá (baja el stock de acá; allá la marcan como recibida).
export function NuevoPase({ local, otras, catalogos, propios }: { local: string; otras: Sucursal[]; catalogos: Record<number, ProductoConteo[]>; propios: ProductoConteo[] }) {
  const [modo, setModo] = useState<"pedir" | "enviar">("pedir");
  const [otra, setOtra] = useState(otras.length === 1 ? otras[0].id : 0);
  const [busca, setBusca] = useState("");
  const [lista, setLista] = useState<ItemPase[]>([]);
  const [nota, setNota] = useState("");
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  // Al pedir se elige de lo que tiene la otra sucursal; al enviar, de lo de acá.
  const productos = modo === "pedir" ? (otra ? (catalogos[otra] ?? []) : []) : propios;
  const suc = otras.find((o) => o.id === otra);
  const nombreOtra = suc ? nombreLocal(suc) : "la otra sucursal";
  const buscando = !!normalizar(busca);
  const hallado = buscarCorrigiendo(productos, (p) => p.texto, busca);
  const encontrados = buscando ? hallado.lista.slice(0, 6) : [];
  const sumar = (p: ProductoConteo) => {
    setLista((l) => sumarAlPase(l, { producto: p.id, nombre: p.nombre, cantidad: 1, unidad: p.unidad, stock: p.exacto ? (p.stock ?? 0) : null }));
    setBusca("");
    setAviso(null);
  };
  const cambiarModo = (m: "pedir" | "enviar") => {
    setModo(m);
    setLista([]);
    setAviso(null);
  };
  const cambiarOtra = (id: number) => {
    setOtra(id);
    if (modo === "pedir") setLista([]);
  };
  const cuanto = sumarCantidades(lista);
  const faltan = lista.filter(faltaStock);

  function confirmar() {
    if (!otra) return setAviso({ ok: false, texto: "Elegí la sucursal." });
    if (!lista.length) return setAviso({ ok: false, texto: "Sumá al menos un producto." });
    if (lista.some((x) => !x.cantidad)) return setAviso({ ok: false, texto: "Revisá las cantidades: hay alguna en cero." });
    if (faltan.length) return setAviso({ ok: false, texto: `${modo === "pedir" ? `${nombreOtra} no tiene` : "No hay"} tanto de ${faltan.map((x) => x.nombre).join(", ")}.` });
    setAviso(null);
    const items = lista.map((x) => ({ producto: x.producto, cantidad: x.cantidad }));
    empezar(async () => {
      const r = await conCodigo(() => (modo === "pedir" ? pedirMercaderia(otra, items, nota) : enviarMercaderia(otra, items, nota)));
      if (r.error) return setAviso({ ok: false, texto: r.error });
      setAviso({
        ok: true,
        texto:
          modo === "pedir"
            ? `Le pediste ${cuanto} a ${nombreOtra}. Te avisamos acá cuando la manden.`
            : `Enviaste ${cuanto} a ${nombreOtra}: ya bajó el stock de acá. Allá la tienen que marcar como recibida.`,
      });
      setLista([]);
      setNota("");
    });
  }

  return (
    <section className="caja p-4 sm:p-5">
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-(--t-capa) p-1 text-sm font-semibold" role="group" aria-label="Qué querés hacer">
        {(["pedir", "enviar"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => cambiarModo(m)} className={`rounded-lg px-3 py-2 ${modo === m ? "bg-white shadow-sm" : "text-(--t-suave)"}`}>
            {m === "pedir" ? "Pedir a otra sucursal" : "Enviar a otra sucursal"}
          </button>
        ))}
      </div>
      <p className="mt-3 text-sm text-(--t-suave)">
        {modo === "pedir" ? (
          <>La gente de la otra sucursal lo ve en su panel y te lo manda. Acá no cambia nada hasta que lo recibas.</>
        ) : (
          <>
            Sale de <b>{local}</b>: baja el stock de acá. La otra sucursal lo suma cuando lo marca como recibido.
          </>
        )}
      </p>

      <label className="mt-3 block text-xs">
        {modo === "pedir" ? "A qué sucursal le pedís" : "A qué sucursal lo mandás"}
        <select value={otra} onChange={(e) => cambiarOtra(Number(e.target.value))} className="campo mt-1">
          {otras.length > 1 ? <option value={0}>Elegí la sucursal…</option> : null}
          {otras.map((o) => (
            <option key={o.id} value={o.id}>
              {o.nombre} · {o.direccion}
            </option>
          ))}
        </select>
      </label>

      <div className="mt-3">
        <div className="flex gap-2">
          <ConVoz apagado={modo === "pedir" && !otra} className="min-w-0 flex-1">
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== "Enter") return;
                e.preventDefault();
                const p = buscarPorCodigo(productos, busca) ?? (encontrados.length === 1 && !hallado.aprox ? encontrados[0] : null);
                if (p) sumar(p);
              }}
              disabled={modo === "pedir" && !otra}
              placeholder={modo === "pedir" ? `Producto de ${otra ? nombreOtra : "la otra sucursal"}` : "Producto o código"}
              aria-label="Sumar producto"
              className="campo pr-12"
            />
          </ConVoz>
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
        {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="mt-1" /> : null}
        {encontrados.length ? (
          <ul className="mt-1 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
            {encontrados.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => sumar(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-(--t-capa-2)">
                  <span className="min-w-0 break-words">{p.nombre}</span>
                  <span className="shrink-0 text-xs text-(--t-tenue)">{p.exacto ? `${modo === "pedir" ? "tienen" : "hay"} ${textoCantidad(p.stock ?? 0, p.unidad)}` : "sin cantidad"}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : buscando ? (
          <p className="mt-1 text-xs text-(--t-tenue)">{modo === "pedir" ? `${nombreOtra} no tiene ese producto.` : "No encontramos ese producto."}</p>
        ) : null}
      </div>

      {lista.length ? (
        <ul className="mt-3 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
          {lista.map((x) => (
            <li key={x.producto} className="flex items-center gap-2 px-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block break-words">{x.nombre}</span>
                <span className={`block text-xs ${faltaStock(x) ? "font-semibold text-[#b42318]" : "text-(--t-tenue)"}`}>
                  {x.stock == null ? "sin cantidad exacta" : `${faltaStock(x) ? "Solo " : ""}${modo === "pedir" ? "tienen" : "hay"} ${textoCantidad(x.stock, x.unidad)}`}
                </span>
              </span>
              <CampoCantidad
                valor={x.cantidad}
                alCambiar={(n) => setLista((l) => l.map((y) => (y.producto === x.producto ? { ...y, cantidad: n } : y)))}
                unidad={x.unidad}
                cero
                vacio
                aria-label={`Cuántos de ${x.nombre}`}
                className="campo w-16 text-center"
              />
              <button type="button" onClick={() => setLista((l) => l.filter((y) => y.producto !== x.producto))} aria-label={`Sacar ${x.nombre}`} className="shrink-0 rounded-lg px-2 py-1 text-(--t-suave) hover:bg-(--t-capa-2)">
                ✕
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-(--t-capa) px-3 py-3 text-center text-sm text-(--t-suave)">{modo === "pedir" ? "Buscá lo que necesitás." : "Buscá lo que vas a mandar."}</p>
      )}

      <label className="mt-3 block text-xs">
        Nota <span className="text-(--t-tenue)">(opcional)</span>
        <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder={modo === "pedir" ? "Ej.: es para un cliente que viene el jueves" : "Ej.: lo lleva Juan el martes"} className="campo mt-1" />
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="button" onClick={confirmar} disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? (modo === "pedir" ? "Pidiendo…" : "Enviando…") : `${modo === "pedir" ? "Pedir" : "Enviar"}${lista.some((x) => x.cantidad) ? ` ${cuanto}` : ""}`}
        </button>
        <span role="status" aria-live="polite" className="min-w-0 text-sm">
          {aviso ? <span className={`font-semibold break-words ${aviso.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>{aviso.ok ? "✔ " : "✖ "}{aviso.texto}</span> : null}
        </span>
      </div>
    </section>
  );
}
