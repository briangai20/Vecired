"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, useTransition } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { asignarCodigo, datosDeCodigo, type DatosCodigo } from "@/app/panel/gestion-acciones";
import type { ProductoMostrador } from "./mostrador";

// El lector (o la pistola) leyó un código que ningún producto tiene. Se puede
// guardar en un producto que ya está cargado sin él, o cargar uno nuevo con el
// código ya puesto (y el nombre y la marca, si VeciRed u Open Food Facts lo conocen).
export function CodigoNuevo({
  codigo,
  pista,
  productos,
  puedeCargar,
  alAsignar,
  cerrar,
}: {
  codigo: string;
  pista?: string; // qué es ese número, si se sabe
  productos: ProductoMostrador[];
  puedeCargar: boolean;
  alAsignar: (p: ProductoMostrador) => void;
  cerrar: () => void;
}) {
  const [datos, setDatos] = useState<DatosCodigo | null | undefined>(undefined);
  const [busca, setBusca] = useState("");
  const [elegido, setElegido] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();

  // Qué producto es: lo buscamos mientras tanto (no frena nada).
  useEffect(() => {
    let vivo = true;
    datosDeCodigo(codigo)
      .then((d) => vivo && setDatos(d))
      .catch(() => vivo && setDatos(null));
    return () => {
      vivo = false;
    };
  }, [codigo]);

  // Primero los que no tienen código; si se escribe algo, los que coinciden.
  const { lista: candidatos, ...hallado } = useMemo(() => {
    const r = normalizar(busca) ? buscarCorrigiendo(productos, (p) => p.texto, busca) : { lista: productos.filter((p) => !p.codigo), aprox: false, corregida: null };
    return { ...r, lista: r.lista.slice(0, 40) };
  }, [busca, productos]);

  function guardar() {
    const p = productos.find((x) => x.id === elegido);
    if (!p) return setError("Elegí el producto.");
    setError(null);
    empezar(async () => {
      const r = await asignarCodigo(p.id, codigo).catch((e: Error) => ({ error: e.message }));
      if (r.error) return setError(r.error);
      alAsignar({ ...p, codigo });
    });
  }

  const alta = new URLSearchParams({ codigo, ...(datos?.nombre ? { nombre: datos.nombre } : {}), ...(datos?.marca ? { marca: datos.marca } : {}) });

  return (
    <div role="region" aria-label="Código de barras nuevo" className="mt-2 rounded-2xl border-2 border-naranja-vivo/60 bg-naranja/10 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 font-semibold break-words">
          El código <span className="font-mono">{codigo}</span> no está cargado.
        </p>
        <button type="button" onClick={cerrar} aria-label="Cerrar" className="-mt-1 -mr-1 shrink-0 rounded-lg px-2 py-1 text-lg leading-none text-marino/60 hover:bg-marino/10">
          ×
        </button>
      </div>
      {pista ? <p className="mt-1 text-xs font-semibold text-[#b45309]">{pista}</p> : null}
      <p className="mt-1 text-xs text-marino/70" aria-live="polite">
        {datos === undefined
          ? "Buscando qué producto es…"
          : datos
            ? <>Parece ser <strong>{datos.nombre}</strong>{datos.marca ? ` (${datos.marca})` : ""}. {datos.fuente === "vecired" ? "Lo cargó otro comercio de VeciRed." : "Dato de Open Food Facts."}</>
            : "No lo encontramos en ninguna base de productos."}
      </p>

      {puedeCargar ? (
        <>
          <p className="mt-3 text-xs font-semibold">¿Es un producto que ya tenés cargado?</p>
          <div className="mt-1 flex flex-wrap gap-2">
            <ConVoz className="min-w-0 basis-full sm:flex-1 sm:basis-auto">
              <input
                type="search"
                value={busca}
                onChange={(e) => {
                  setBusca(e.target.value);
                  setElegido(null);
                }}
                placeholder="Buscá el producto…"
                aria-label="Buscar el producto que tiene este código"
                className="campo py-1.5 pr-12"
              />
            </ConVoz>
            <select value={elegido ?? ""} onChange={(e) => setElegido(Number(e.target.value) || null)} aria-label="Producto" className="campo min-w-0 basis-full py-1.5 sm:flex-1 sm:basis-auto">
              <option value="">{candidatos.length ? "Elegí el producto" : "No hay coincidencias"}</option>
              {candidatos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                  {p.codigo ? ` · ya tiene ${p.codigo}` : ""}
                </option>
              ))}
            </select>
            <button type="button" onClick={guardar} disabled={guardando || !elegido} className="boton flex-1 rounded-xl px-3 py-2 sm:flex-none sm:shrink-0 sm:py-1.5 text-xs font-semibold disabled:opacity-50">
              {guardando ? "Guardando…" : "Guardarle el código"}
            </button>
          </div>
          {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="mt-1" /> : null}
          {error ? (
            <p role="alert" className="mt-1 text-xs font-semibold text-[#b42318]">
              {error}
            </p>
          ) : null}
          <p className="mt-3 text-xs">
            ¿Es nuevo?{" "}
            <Link href={`/panel/productos?${alta}#nuevo`} className="font-semibold text-[#c2410c] underline">
              Cargarlo como producto nuevo
            </Link>
            {datos ? " (con el nombre ya puesto)" : " (con el código ya puesto)"}
          </p>
        </>
      ) : (
        <p className="mt-2 text-xs">Pedile al dueño o al encargado que lo cargue en Productos y stock. Mientras, podés venderlo como ítem suelto.</p>
      )}
    </div>
  );
}
