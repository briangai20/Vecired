"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { borrarLista, cambiarLista, crearLista } from "@/app/panel/gestion-acciones";
import { plata, plataExacta } from "@/lib/formato";
import { precioEnLista, REDONDEOS, textoAjuste } from "@/lib/panel/listas";

type Fila = { id: number; nombre: string; ajuste: number; redondeo: number; fijos: number; clientes: number };

export function Listas({ listas }: { listas: Fila[] }) {
  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start">
      <section className="space-y-3">
        {listas.length ? (
          listas.map((l) => <TarjetaLista key={l.id} lista={l} />)
        ) : (
          <div className="caja p-5 text-sm text-(--t-suave)">
            <p className="font-bold text-(--t-texto)">Todavía no tenés listas.</p>
            <p className="mt-1">Mientras tanto todo se cobra con el precio normal de cada producto. Creá, por ejemplo, una lista “Mayorista” con 15 % menos.</p>
          </div>
        )}
      </section>
      <FormLista />
    </div>
  );
}

// Crear (o editar) una lista: nombre, cuánto sube o baja y el redondeo.
function FormLista({ lista, alTerminar }: { lista?: Fila; alTerminar?: () => void }) {
  const [nombre, setNombre] = useState(lista?.nombre ?? "");
  const [sentido, setSentido] = useState<"menos" | "mas">(lista && lista.ajuste > 0 ? "mas" : "menos");
  const [porcentaje, setPorcentaje] = useState(lista ? String(Math.abs(lista.ajuste)).replace(".", ",") : "");
  const [redondeo, setRedondeo] = useState(lista?.redondeo ?? 10);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const num = Number(porcentaje.replace(",", ".")) || 0;
  const ajuste = sentido === "menos" ? -num : num;

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (num < 0 || num > (sentido === "menos" ? 90 : 300)) return setError(sentido === "menos" ? "El descuento va de 0 a 90 %." : "El aumento va de 0 a 300 %.");
    empezar(async () => {
      const r = lista ? await cambiarLista(lista.id, nombre, ajuste, redondeo) : await crearLista(nombre, ajuste, redondeo);
      if (r.error) return setError(r.error);
      if (!lista) {
        setNombre("");
        setPorcentaje("");
      }
      alTerminar?.();
    });
  }

  return (
    <form onSubmit={guardar} className={lista ? "mt-3 space-y-3 border-t border-(--t-borde) pt-3" : "caja space-y-3 p-4 sm:p-5"}>
      {lista ? null : <h2 className="text-lg font-black">Nueva lista</h2>}
      <label className="block text-xs">
        Nombre
        <input value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={40} required placeholder="Ej.: Mayorista" className="campo mt-1" />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-xs">
          Precio
          <select value={sentido} onChange={(e) => setSentido(e.target.value as "menos" | "mas")} className="campo mt-1">
            <option value="menos">Más barato</option>
            <option value="mas">Más caro</option>
          </select>
        </label>
        <label className="block text-xs">
          Porcentaje
          <span className="relative mt-1 block">
            <input value={porcentaje} onChange={(e) => setPorcentaje(e.target.value.replace(/[^\d,.]/g, "").slice(0, 6))} inputMode="decimal" placeholder="15" className="campo pr-7" />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-(--t-tenue)">%</span>
          </span>
        </label>
      </div>
      <label className="block text-xs">
        Redondear el precio
        <select value={redondeo} onChange={(e) => setRedondeo(Number(e.target.value))} className="campo mt-1">
          {REDONDEOS.map((r) => (
            <option key={r.valor} value={r.valor}>
              {r.texto}
            </option>
          ))}
        </select>
      </label>
      <p className="rounded-xl bg-(--t-capa) px-3 py-2 text-xs text-(--t-suave)">
        {(() => {
          // Los dos pasos: primero el porcentaje y después el redondeo.
          const conAjuste = precioEnLista(1250, { ajuste, redondeo: 0 }) ?? 0;
          const final = precioEnLista(1250, { ajuste, redondeo }) ?? 0;
          const fuerte = (n: number) => <b className="text-(--t-texto)">{plataExacta(n)}</b>;
          if (!ajuste) return <>Ejemplo: algo de {plata(1250)} queda en {fuerte(final)}.</>;
          return (
            <>
              Ejemplo: {plata(1250)} con {textoAjuste(ajuste)} = {redondeo && final !== conAjuste ? plataExacta(conAjuste) : fuerte(conAjuste)}
              {redondeo && final !== conAjuste ? (
                <>
                  {" "}→ redondeado {REDONDEOS.find((r) => r.valor === redondeo)?.texto.toLowerCase()}: {fuerte(final)}
                </>
              ) : null}
              .
            </>
          );
        })()}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <button disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? "Guardando…" : lista ? "Guardar" : "Crear la lista"}
        </button>
        {lista ? (
          <button type="button" onClick={alTerminar} className="rounded-xl px-3 py-2 text-sm font-semibold text-(--t-suave)">
            Volver
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </form>
  );
}

function TarjetaLista({ lista }: { lista: Fila }) {
  const [editando, setEditando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const redondeo = REDONDEOS.find((r) => r.valor === lista.redondeo)?.texto.toLowerCase();

  return (
    <article className="caja p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-black break-words">{lista.nombre}</h2>
          <p className="text-sm text-(--t-suave)">
            {textoAjuste(lista.ajuste)}
            {lista.redondeo ? `, redondeado ${redondeo}` : ""}
            {lista.fijos ? ` · ${lista.fijos} ${lista.fijos === 1 ? "producto con precio fijo" : "productos con precio fijo"}` : ""}
          </p>
          <p className="text-xs text-(--t-tenue)">{lista.clientes ? `${lista.clientes} ${lista.clientes === 1 ? "cliente la tiene" : "clientes la tienen"}` : "Ningún cliente la tiene todavía"}</p>
        </div>
        <Link href={`/panel/listas/${lista.id}`} className="boton shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold">
          Precios y clientes →
        </Link>
      </div>
      {editando ? (
        <FormLista lista={lista} alTerminar={() => setEditando(false)} />
      ) : (
        <div className="mt-2 flex flex-wrap gap-2 text-sm">
          <button type="button" onClick={() => setEditando(true)} className="rounded-lg border border-(--t-borde) px-3 py-1 font-semibold hover:bg-(--t-capa-2)">
            Editar
          </button>
          {borrando ? (
            <>
              <span className="self-center text-xs">¿Borrar “{lista.nombre}”? Los clientes que la tienen vuelven al precio normal.</span>
              <button
                type="button"
                disabled={haciendo}
                onClick={() =>
                  empezar(async () => {
                    const r = await borrarLista(lista.id);
                    if (r.error) setError(r.error);
                  })
                }
                className="rounded-lg bg-[#b42318] px-3 py-1 font-semibold text-white"
              >
                Sí, borrar
              </button>
              <button type="button" onClick={() => setBorrando(false)} className="rounded-lg px-3 py-1 font-semibold text-(--t-suave)">
                No
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setBorrando(true)} className="rounded-lg px-3 py-1 font-semibold text-[#b42318] hover:bg-(--t-capa-2)">
              Borrar
            </button>
          )}
        </div>
      )}
      {error ? <p className="mt-2 text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </article>
  );
}
