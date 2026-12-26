"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ListaConMas } from "@/components/lista-con-mas";
import { BotonVoz } from "@/components/boton-voz";
import { leerOrden, ordenarCatalogo, ORDENES_CATALOGO, type OrdenCatalogo } from "@/lib/orden-catalogo";
import { coincideExacto, conAcentos, corregir, criterioParecido, palabrasBuscadas, palabrasDe, parecido, vocabulario } from "@/lib/busqueda";

export type ItemCatalogo = { clave: string; texto: string; precio: number | null; hay: boolean; tarjeta: ReactNode };

const GRILLA = "mt-4 grid grid-cols-2 gap-2 sm:gap-4 xl:grid-cols-3";

// Buscador del catálogo de un local: filtra las tarjetas mientras se escribe,
// sin Enter. Cada palabra tiene que aparecer en el nombre, la marca, la
// descripción o el grupo ("collar rojo" encuentra "Collar de cuero rojo").
// Si no aparece tal cual, entiende errores de tipeo ("martiyo" → "martillo");
// y si el local no lo tiene, lo dice y deja seguir mirando el resto.
export function Catalogo({
  comercio,
  items,
  inicial,
  ordenInicial = "nombre",
  stockInicial = false,
}: {
  comercio: string;
  items: ItemCatalogo[];
  inicial: string;
  ordenInicial?: OrdenCatalogo;
  stockInicial?: boolean;
}) {
  const [q, setQ] = useState(inicial);
  const [orden, setOrden] = useState(ordenInicial);
  const [conStock, setConStock] = useState(stockInicial);
  const buscadas = palabrasBuscadas(q);
  const conPalabras = useMemo(() => items.map((i) => ({ i, palabras: palabrasDe(i.texto) })), [items]);
  const vocab = useMemo(() => vocabulario(items.map((i) => i.texto)), [items]);

  const exactos = buscadas.length ? items.filter((i) => coincideExacto(i.texto, buscadas)) : items;
  const criterio = buscadas.length && !exactos.length ? criterioParecido(conPalabras.map((x) => x.palabras), buscadas) : null;
  const aprox = criterio ? conPalabras.filter((x) => criterio.pasa(x.palabras)).map((x) => x.i) : [];
  const hallados = exactos.length ? exactos : aprox;
  const visibles = ordenarCatalogo(hallados, orden, conStock);
  const sinAcentos = aprox.length ? corregir(q, vocab) : null;
  const corregida = sinAcentos && conAcentos(sinAcentos, [q, ...aprox.map((i) => i.texto)]);
  // Si no hay nada, el resto del local, primero lo que más se parece.
  const otros =
    buscadas.length && !hallados.length
      ? conPalabras
          .map((x) => ({ i: x.i, p: parecido(x.palabras, buscadas) }))
          .sort((a, b) => b.p - a.p)
          .map((x) => x.i)
          .filter((i) => !conStock || i.hay)
      : [];

  // Deja lo elegido en la dirección, para compartirlo o volver con "atrás", sin recargar.
  function anotar(clave: string, valor: string) {
    const url = new URL(window.location.href);
    if (valor) url.searchParams.set(clave, valor);
    else url.searchParams.delete(clave);
    window.history.replaceState(window.history.state, "", url);
  }
  function cambiar(valor: string) {
    setQ(valor);
    anotar("q", valor.trim());
  }
  function ordenar(valor: OrdenCatalogo) {
    setOrden(valor);
    anotar("orden", valor === "nombre" ? "" : valor);
  }
  function soloConStock(valor: boolean) {
    setConStock(valor);
    anotar("stock", valor ? "1" : "");
  }

  const grilla = (lista: ItemCatalogo[], clave: string) => (
    // Al cambiar la búsqueda vuelve a mostrar solo los primeros.
    <ListaConMas key={clave} deA={12} deACelular={6} que="productos" className={GRILLA}>
      {lista.map((i) => (
        <div key={i.clave} className="contents">
          {i.tarjeta}
        </div>
      ))}
    </ListaConMas>
  );

  return (
    <>
      <form className="relative mt-6" role="search" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="catq" className="sr-only">
          Buscar un producto en {comercio}
        </label>
        <input
          id="catq"
          name="q"
          type="search"
          autoComplete="off"
          value={q}
          onChange={(e) => cambiar(e.target.value)}
          placeholder="Buscar un producto…"
          className="campo pr-12"
        />
        <BotonVoz alEscuchar={cambiar} alTerminar={cambiar} className="absolute top-1/2 right-1.5 -translate-y-1/2" />
      </form>
      {items.length > 1 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <select value={orden} onChange={(e) => ordenar(leerOrden(e.target.value))} aria-label="Ordenar los productos" className="campo w-auto py-2 text-sm">
            {Object.entries(ORDENES_CATALOGO).map(([v, t]) => (
              <option key={v} value={v}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            aria-pressed={conStock}
            onClick={() => soloConStock(!conStock)}
            className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${conStock ? "border-naranja-vivo bg-naranja/20" : "border-white/25 hover:bg-white/10"}`}
          >
            {conStock ? "✓ " : ""}Con stock
          </button>
        </div>
      ) : null}
      <p className="mt-2 text-xs text-white/80" role="status">
        {buscadas.length
          ? `${visibles.length} resultado${visibles.length === 1 ? "" : "s"} en este local`
          : conStock
            ? `${visibles.length} de ${items.length} productos con stock`
            : `${items.length} productos en este local`}
      </p>

      {items.length === 0 ? (
        <div className="mt-4 rounded-2xl border border-dashed border-white/30 p-8 text-center text-sm">Este comercio todavía no cargó productos.</div>
      ) : hallados.length && !visibles.length ? (
        // Está (o hay productos), pero ninguno con stock: no es lo mismo que no tenerlo.
        <div className="mt-4 rounded-2xl border border-dashed border-white/30 p-5 text-center text-sm">
          <p>{buscadas.length ? "Lo que encontramos en este local no tiene stock ahora." : `${comercio} no tiene productos con stock en este momento.`}</p>
          <button type="button" onClick={() => soloConStock(false)} className="mt-2 font-semibold text-naranja-vivo underline">
            Ver también lo que no tiene stock
          </button>
        </div>
      ) : visibles.length ? (
        <>
          {aprox.length ? (
            <p className="mt-3 rounded-xl bg-white/10 px-3 py-2 text-sm">
              No encontramos “{q.trim()}” tal cual.{" "}
              {corregida ? (
                <>
                  Te mostramos resultados de{" "}
                  <button type="button" onClick={() => cambiar(corregida)} className="font-bold text-naranja-vivo underline">
                    “{corregida}”
                  </button>
                  .
                </>
              ) : (
                "Te mostramos lo más parecido."
              )}
            </p>
          ) : null}
          {grilla(visibles, `${buscadas.join(" ")}|${orden}|${conStock}`)}
        </>
      ) : (
        <>
          <div className="mt-4 rounded-2xl border border-dashed border-white/30 p-5 text-center text-sm">
            <p>
              <b>“{q.trim()}”</b> no está en {comercio}.
            </p>
            <p className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-2">
              <Link href={`/?q=${encodeURIComponent(q.trim())}`} className="font-semibold text-naranja-vivo underline">
                Buscarlo en otros comercios cerca
              </Link>
              <button type="button" onClick={() => cambiar("")} className="underline">
                Ver todo el catálogo
              </button>
            </p>
          </div>
          {otros.length ? <h2 className="titulo-seccion mt-6">Otros productos de {comercio}</h2> : null}
          {grilla(otros, `otros-${buscadas.join(" ")}-${conStock}`)}
        </>
      )}
    </>
  );
}
