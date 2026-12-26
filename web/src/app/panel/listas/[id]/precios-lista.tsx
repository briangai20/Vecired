"use client";

import { useState, useTransition } from "react";
import { listaDeCliente, precioFijoEnLista } from "@/app/panel/gestion-acciones";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { plata } from "@/lib/formato";
import { leerPrecio, precioEnLista, type ListaPrecios } from "@/lib/panel/listas";

type Producto = { id: number; nombre: string; precio: number | null; texto: string };
type Cliente = { id: number; nombre: string; lista: number | null };

const POR_PAGINA = 60;


export function PreciosLista({ lista, productos, fijos: fijosIniciales, clientes, conClientes }: { conClientes: boolean; lista: Omit<ListaPrecios, "fijos">; productos: Producto[]; fijos: Record<number, number>; clientes: Cliente[] }) {
  const [busca, setBusca] = useState("");
  const [soloFijos, setSoloFijos] = useState(false);
  const [mostrar, setMostrar] = useState(POR_PAGINA);
  const [fijos, setFijos] = useState(fijosIniciales);
  const { lista: filtrados, ...hallado } = buscarCorrigiendo(soloFijos ? productos.filter((p) => fijos[p.id] != null) : productos, (p) => p.texto, busca);
  const cuantosFijos = Object.keys(fijos).length;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,20rem)] lg:items-start">
      <section className="caja @container p-4 sm:p-5">
        <h2 className="text-lg font-black">Precios en esta lista</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <ConVoz className="min-w-0 flex-1">
            <input value={busca} onChange={(e) => { setBusca(e.target.value); setMostrar(POR_PAGINA); }} placeholder="Buscar producto o código" aria-label="Buscar producto" className="campo pr-12" />
          </ConVoz>
          <label className="flex items-center gap-1.5 text-sm">
            <input type="checkbox" checked={soloFijos} onChange={(e) => setSoloFijos(e.target.checked)} className="h-4 w-4 accent-naranja" />
            Solo con precio fijo ({cuantosFijos})
          </label>
        </div>
        {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
        {filtrados.length ? (
          <ul className="mt-3 divide-y divide-(--t-borde) text-sm">
            <li className="hidden grid-cols-[minmax(0,1fr)_6rem_6rem_8rem] gap-3 pb-1 text-xs text-(--t-tenue) @lg:grid">
              <span>Producto</span>
              <span className="text-right">Normal</span>
              <span className="text-right">En la lista</span>
              <span className="text-right">Precio fijo</span>
            </li>
            {filtrados.slice(0, mostrar).map((p) => (
              <FilaPrecio
                key={p.id}
                listaId={lista.id}
                producto={p}
                deLista={precioEnLista(p.precio, lista)}
                fijo={fijos[p.id] ?? null}
                alGuardar={(v) =>
                  setFijos((f) => {
                    const n = { ...f };
                    if (v == null) delete n[p.id];
                    else n[p.id] = v;
                    return n;
                  })
                }
              />
            ))}
          </ul>
        ) : (
          <p className="mt-3 rounded-xl bg-(--t-capa) px-3 py-3 text-center text-sm text-(--t-suave)">{soloFijos ? "Ningún producto tiene precio fijo en esta lista." : "No encontramos ese producto."}</p>
        )}
        {filtrados.length > mostrar ? (
          <button type="button" onClick={() => setMostrar((m) => m + POR_PAGINA)} className="mt-3 w-full rounded-xl border border-(--t-borde) py-2 text-sm font-semibold hover:bg-(--t-capa-2)">
            Ver más ({filtrados.length - mostrar})
          </button>
        ) : null}
      </section>
      {conClientes ? <ClientesLista listaId={lista.id} nombre={lista.nombre} clientes={clientes} /> : null}
    </div>
  );
}

function FilaPrecio({ listaId, producto, deLista, fijo, alGuardar }: { listaId: number; producto: Producto; deLista: number | null; fijo: number | null; alGuardar: (v: number | null) => void }) {
  const [valor, setValor] = useState(fijo == null ? "" : String(fijo).replace(".", ","));
  const [estado, setEstado] = useState<"" | "guardando" | "ok" | string>("");
  const [, empezar] = useTransition();
  const cuenta = deLista;
  const sinFijo = fijo == null;

  function guardar() {
    const nuevo = leerPrecio(valor);
    if (nuevo != null && (!Number.isFinite(nuevo) || nuevo < 0)) return setEstado("Precio no válido");
    if (nuevo === fijo) return;
    setEstado("guardando");
    empezar(async () => {
      const r = await precioFijoEnLista(listaId, producto.id, nuevo);
      if (r.error) return setEstado(r.error);
      alGuardar(nuevo);
      setEstado("ok");
    });
  }

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_8rem] items-center gap-x-3 gap-y-1 py-2 @lg:grid-cols-[minmax(0,1fr)_6rem_6rem_8rem]">
      <span className="min-w-0 break-words">
        {producto.nombre}
        <span className="block text-xs text-(--t-tenue) @lg:hidden">
          Normal {producto.precio == null ? "—" : plata(producto.precio)} · Lista {cuenta == null ? "—" : plata(cuenta)}
        </span>
      </span>
      <span className="hidden text-right text-(--t-suave) @lg:block">{producto.precio == null ? "—" : plata(producto.precio)}</span>
      <span className={`hidden text-right @lg:block ${sinFijo ? "font-bold" : "text-(--t-tenue) line-through"}`}>{cuenta == null ? "—" : plata(cuenta)}</span>
      <span className="text-right">
        <input
          value={valor}
          onChange={(e) => {
            setValor(e.target.value.replace(/[^\d,.]/g, "").slice(0, 12));
            setEstado("");
          }}
          onBlur={guardar}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              (e.target as HTMLInputElement).blur();
            }
          }}
          inputMode="decimal"
          placeholder={cuenta == null ? "$" : String(cuenta).replace(".", ",")}
          aria-label={`Precio fijo de ${producto.nombre} en la lista`}
          className={`campo w-full py-1.5 text-right ${sinFijo ? "" : "font-bold"}`}
        />
        <span className={`block text-[11px] ${estado && estado !== "ok" && estado !== "guardando" ? "text-[#b42318]" : "text-(--t-tenue)"}`}>
          {estado === "guardando" ? "Guardando…" : estado === "ok" ? (sinFijo ? "✔ Vuelve a la cuenta" : "✔ Guardado") : estado || (sinFijo ? "" : "fijo")}
        </span>
      </span>
    </li>
  );
}

function ClientesLista({ listaId, nombre, clientes: iniciales }: { listaId: number; nombre: string; clientes: Cliente[] }) {
  const [clientes, setClientes] = useState(iniciales);
  const [elegido, setElegido] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const suyos = clientes.filter((c) => c.lista === listaId);
  const otros = clientes.filter((c) => c.lista !== listaId);

  const cambiar = (id: number, lista: number | null) => {
    setError(null);
    empezar(async () => {
      const r = await listaDeCliente(id, lista);
      if (r.error) return setError(r.error);
      setClientes((cs) => cs.map((c) => (c.id === id ? { ...c, lista } : c)));
      setElegido(0);
    });
  };

  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-lg font-black">Clientes con esta lista</h2>
      <p className="mt-1 text-sm text-(--t-suave)">Cuando los elegís en el mostrador, se cobra con “{nombre}” sin tocar nada.</p>
      {suyos.length ? (
        <ul className="mt-3 divide-y divide-(--t-borde) text-sm">
          {suyos.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-2 py-2">
              <span className="min-w-0 break-words">{c.nombre}</span>
              <button type="button" disabled={haciendo} onClick={() => cambiar(c.id, null)} className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-(--t-suave) hover:bg-(--t-capa-2)">
                Quitar
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 rounded-xl bg-(--t-capa) px-3 py-2 text-sm text-(--t-suave)">Ningún cliente tiene esta lista.</p>
      )}
      {otros.length ? (
        <div className="mt-3 flex gap-2">
          <select value={elegido} onChange={(e) => setElegido(Number(e.target.value))} aria-label="Sumar un cliente a la lista" className="campo min-w-0 flex-1">
            <option value={0}>Sumar un cliente…</option>
            {otros.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre}
                {c.lista ? " (tiene otra lista)" : ""}
              </option>
            ))}
          </select>
          <button type="button" disabled={!elegido || haciendo} onClick={() => cambiar(elegido, listaId)} className="boton shrink-0 rounded-xl px-3 text-sm font-semibold disabled:opacity-60">
            Sumar
          </button>
        </div>
      ) : clientes.length ? null : (
        <p className="mt-2 text-xs text-(--t-tenue)">Cargá tus clientes en “Clientes y cuenta corriente”.</p>
      )}
      {error ? <p className="mt-2 text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </section>
  );
}
