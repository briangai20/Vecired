"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { ConVoz } from "@/components/con-voz";
import { normalizar } from "@/lib/busqueda";
import { plataExacta } from "@/lib/formato";
import { buscarClientes } from "@/lib/panel/buscar-clientes";

type Cliente = { id: number; nombre: string; saldo: number; telefono?: string | null };

const MUESTRA = 8;

// El cliente de la venta: se escribe (o se dice) el nombre o el teléfono y se
// toca en la lista. Si se deja a medio escribir no queda nadie elegido, y el
// campo se vacía para que se note.
export function ElegirCliente({ clientes, elegido, alElegir, etiqueta, vacio }: { clientes: Cliente[]; elegido: Cliente | null; alElegir: (id: number | null) => void; etiqueta: string; vacio: string }) {
  const id = useId();
  const caja = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [abierto, setAbierto] = useState(false);
  const [activa, setActiva] = useState(-1);

  const hallado = abierto ? buscarClientes(clientes, texto) : { lista: [], aprox: false, corregida: null };
  const visibles = hallado.lista.slice(0, MUESTRA);

  const cerrar = () => {
    setAbierto(false);
    setTexto("");
    setActiva(-1);
  };
  const elegir = (c: Cliente) => {
    alElegir(c.id);
    cerrar();
  };

  // Tocar afuera la cierra (al buscar por voz en el celular el campo no tiene el foco).
  useEffect(() => {
    if (!abierto) return;
    const afuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) cerrar();
    };
    document.addEventListener("pointerdown", afuera);
    return () => document.removeEventListener("pointerdown", afuera);
  }, [abierto]);

  function teclas(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape" && abierto) {
      e.preventDefault();
      e.stopPropagation(); // que no borre también lo buscado en el mostrador
      cerrar();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setAbierto(true);
      const n = visibles.length + 1;
      setActiva((a) => ((((a + 1 + (e.key === "ArrowDown" ? 1 : -1)) % n) + n) % n) - 1);
    } else if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
      e.preventDefault();
      if (visibles[activa]) elegir(visibles[activa]);
      else if (normalizar(texto) && hallado.lista.length === 1 && !hallado.aprox) elegir(hallado.lista[0]);
    }
  }

  if (elegido)
    return (
      <div className="min-w-0 flex-1">
        {etiqueta}
        <div className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-naranja bg-naranja/10 py-1.5 pr-1.5 pl-3">
          {/* w-0: un nombre largo se corta en vez de ensanchar la pantalla. */}
          <span className="w-0 flex-1 truncate text-sm font-semibold">{elegido.nombre}</span>
          <button type="button" onClick={() => alElegir(null)} aria-label={`Quitar a ${elegido.nombre}`} className="shrink-0 rounded-lg px-2 py-1 font-semibold underline hover:bg-(--t-capa-2)">
            Quitar
          </button>
        </div>
      </div>
    );

  return (
    <div
      ref={caja}
      className="relative min-w-0 flex-1"
      onBlur={(e) => {
        // Se fue con Tab a otra parte.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) cerrar();
      }}
    >
      <label htmlFor={`${id}-campo`}>{etiqueta}</label>
      <ConVoz className="mt-1">
        <input
          id={`${id}-campo`}
          value={texto}
          onChange={(e) => {
            setTexto(e.target.value);
            setAbierto(true);
            setActiva(-1);
          }}
          onFocus={() => setAbierto(true)}
          onClick={() => setAbierto(true)}
          onKeyDown={teclas}
          role="combobox"
          aria-expanded={abierto}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          aria-activedescendant={abierto && visibles[activa] ? `${id}-${activa}` : undefined}
          autoComplete="off"
          placeholder={vacio}
          className="campo py-1.5 pr-12"
        />
      </ConVoz>
      {abierto ? (
        <div className="absolute inset-x-0 top-full z-30 mt-1 rounded-xl border border-marino/15 bg-white py-1 text-sm text-marino shadow-xl">
          {hallado.aprox ? <AvisoCorreccion q={texto} corregida={hallado.corregida} alCorregir={setTexto} className="px-3 py-1.5" /> : null}
          <ul id={`${id}-lista`} role="listbox" aria-label="Clientes" className="max-h-64 overflow-y-auto">
            {visibles.map((c, i) => (
              <li
                key={c.id}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === activa}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(c)}
                onMouseEnter={() => setActiva(i)}
                className={`flex cursor-pointer items-center justify-between gap-2 px-3 py-2 ${i === activa ? "bg-naranja/10" : ""}`}
              >
                <span className="w-0 flex-1">
                  <span className="block truncate font-semibold">{c.nombre}</span>
                  {c.telefono ? <span className="block text-xs text-marino/60">{c.telefono}</span> : null}
                </span>
                {c.saldo > 0 ? <span className="shrink-0 text-xs font-semibold text-[#c2410c]">debe {plataExacta(c.saldo)}</span> : null}
              </li>
            ))}
          </ul>
          {hallado.lista.length > MUESTRA ? <p className="px-3 py-1.5 text-xs text-marino/60">Hay {hallado.lista.length - MUESTRA} más: escribí el nombre o el teléfono.</p> : null}
          {visibles.length ? null : <p className="px-3 py-2 text-marino/65">{clientes.length ? "No hay ningún cliente con esa búsqueda." : "Todavía no hay clientes."}</p>}
        </div>
      ) : null}
    </div>
  );
}
