"use client";

import { useActionState, useMemo, useState } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { agregarVencimiento } from "../gestion-acciones";
import { unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

type Producto = { id: number; nombre: string; codigo: string | null; unidad: string };

// Anotar a mano una tanda que vence (lo que llega con la compra se anota solo
// si se carga la fecha en Compras).
export function NuevoVencimiento({ productos, hoy }: { productos: Producto[]; hoy: string }) {
  const [estado, accion, guardando] = useActionState(agregarVencimiento, {});
  const [busca, setBusca] = useState("");
  const [elegido, setElegido] = useState<Producto | null>(null);
  // Después de anotar, se vacía para cargar el siguiente.
  const [anotado, setAnotado] = useState(estado.id);
  if (estado.id !== anotado) {
    setAnotado(estado.id);
    setElegido(null);
  }

  const { lista: sugeridos, ...hallado } = useMemo(() => {
    const nada = { aprox: false, corregida: null };
    if (!normalizar(busca)) return { ...nada, lista: [] };
    const t = normalizar(busca).replace(/\s/g, "");
    const exacto = productos.filter((p) => p.codigo && normalizar(p.codigo).replace(/\s/g, "") === t);
    if (exacto.length) return { ...nada, lista: exacto.slice(0, 8) };
    const r = buscarCorrigiendo(productos, (p) => `${p.nombre} ${p.codigo ?? ""}`, busca);
    return { ...r, lista: r.lista.slice(0, 8) };
  }, [busca, productos]);

  return (
    <form
      key={estado.id ?? "nuevo"}
      action={accion}
      className="space-y-3 text-sm"
    >
      <div className="relative">
        <label htmlFor="venc-producto" className="text-xs font-semibold text-marino/70">
          Producto
        </label>
        {elegido ? (
          <div className="mt-1 flex items-center justify-between gap-2 rounded-xl border border-naranja bg-naranja/10 px-3 py-2">
            <span className="min-w-0 truncate font-semibold">{elegido.nombre}</span>
            <button type="button" onClick={() => setElegido(null)} className="shrink-0 text-xs font-semibold underline">
              Cambiar
            </button>
          </div>
        ) : (
          <ConVoz className="mt-1">
            <input
              id="venc-producto"
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  if (sugeridos.length === 1 && !hallado.aprox) {
                    setElegido(sugeridos[0]);
                    setBusca("");
                  }
                }
              }}
              autoComplete="off"
              placeholder="Nombre o código…"
              className="campo pr-12"
            />
          </ConVoz>
        )}
        <input type="hidden" name="producto" value={elegido?.id ?? ""} />
        {!elegido && sugeridos.length ? (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-marino/15 bg-white py-1 shadow-xl">
            {hallado.aprox ? (
              <li>
                <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="px-3 py-1.5" />
              </li>
            ) : null}
            {sugeridos.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    setElegido(p);
                    setBusca("");
                  }}
                  className="block w-full truncate px-3 py-2 text-left font-semibold hover:bg-naranja/10"
                >
                  {p.nombre}
                </button>
              </li>
            ))}
          </ul>
        ) : !elegido && busca.trim() ? (
          <p className="mt-1 text-xs text-marino/60">No hay productos con eso.</p>
        ) : null}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs font-semibold text-marino/70">
          Vence el
          <input name="vence" type="date" required min={`${Number(hoy.slice(0, 4)) - 1}${hoy.slice(4)}`} className="campo mt-1 w-full py-2 font-normal" />
        </label>
        <label className="text-xs font-semibold text-marino/70">
          {vaSuelto(elegido?.unidad) ? `Cuánto, en ${UNIDADES[unidadDe(elegido?.unidad)].sufijo}` : "Cuántas unidades"} (opcional)
          <input name="cantidad" type="number" min={vaSuelto(elegido?.unidad) ? 0.001 : 1} step={vaSuelto(elegido?.unidad) ? 0.001 : 1} max={99999} inputMode={vaSuelto(elegido?.unidad) ? "decimal" : "numeric"} className="campo mt-1 w-full py-2 font-normal" />
        </label>
      </div>
      <label className="block text-xs font-semibold text-marino/70">
        Nota (opcional)
        <input name="nota" maxLength={120} placeholder="Ej.: lote 2311, estante de abajo" className="campo mt-1 w-full py-2 font-normal" />
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={guardando || !elegido} className="boton rounded-xl px-4 py-2.5 font-semibold disabled:opacity-50">
          {guardando ? "Anotando…" : "Anotar vencimiento"}
        </button>
        {estado.error ? (
          <span role="alert" className="text-[#c92a2a]">
            {estado.error}
          </span>
        ) : estado.ok ? (
          <span role="status" className="text-[#15803d]">
            {estado.ok}
          </span>
        ) : null}
      </div>
    </form>
  );
}
