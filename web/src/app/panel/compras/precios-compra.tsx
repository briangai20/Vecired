"use client";

import { useState } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { plataExacta } from "@/lib/formato";
import { BotonVerMas } from "@/components/panel/ver-mas";
import { BarraGuardar, CampoPrecio, usePreciosPendientes } from "./campo-precio";
import { porUnidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

export type PrecioCompra = { id: number; nombre: string; unidad?: string; codigo: string | null; proveedor: number | null; precio: number | null; actualizado: string | null };

const cuando = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short", year: "2-digit" });

// La lista de precios de compra: lo que le pagás al proveedor por cada
// producto. Se muestra para mirar; con "Editar precios" se pueden cambiar.
// Al cargar una compra, el precio viene puesto de acá (y si en la compra se
// pone otro, esta lista se actualiza sola).
export function PreciosCompra({ productos, proveedores }: { productos: PrecioCompra[]; proveedores: { id: number; nombre: string }[] }) {
  const [editando, setEditando] = useState(false);
  const [busca, setBusca] = useState("");
  const [de, setDe] = useState("");
  const [sinPrecio, setSinPrecio] = useState(false);
  const [cuantos, setCuantos] = useState(30);
  const pendientes = usePreciosPendientes(productos);
  const nombreDe = new Map(proveedores.map((p) => [p.id, p.nombre]));
  const { lista, ...hallado } = buscarCorrigiendo(
    productos.filter((p) => (!de || (de === "sin" ? p.proveedor == null : p.proveedor === Number(de))) && (!sinPrecio || p.precio == null)),
    (p) => `${p.nombre} ${p.codigo ?? ""}`,
    busca,
  );
  const conPrecio = productos.filter((p) => p.precio != null).length;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <ConVoz className="max-w-xs flex-1 basis-48">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar producto…" aria-label="Buscar producto" className="campo py-2 pr-12" />
        </ConVoz>
        <select value={de} onChange={(e) => setDe(e.target.value)} aria-label="Proveedor" className="campo w-48 py-2 text-sm">
          <option value="">Todos los proveedores</option>
          {proveedores.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
          <option value="sin">Sin proveedor</option>
        </select>
        <label className="flex items-center gap-1.5 text-sm">
          <input type="checkbox" checked={sinPrecio} onChange={(e) => setSinPrecio(e.target.checked)} /> Sin precio
        </label>
        <button
          type="button"
          onClick={() => {
            if (editando && pendientes.cuantos && !confirm("Tenés precios sin guardar. ¿Salir sin guardarlos?")) return;
            if (editando) pendientes.descartar();
            setEditando((e) => !e);
          }}
          className={`ml-auto rounded-lg px-3 py-2 text-sm font-semibold ${editando ? "boton" : "border border-marino/20 hover:bg-marino/5"}`}
        >
          {editando ? "Terminar de editar" : "Editar precios"}
        </button>
      </div>
      <p className="mt-2 text-xs text-marino/60">
        {conPrecio} de {productos.length} productos tienen precio de compra.
        {editando ? " Escribí los precios y tocá “Guardar cambios” abajo." : ""}
      </p>

      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
      <ul className="mt-2 divide-y divide-marino/10">
        {lista.slice(0, cuantos).map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
            <span className="min-w-0 flex-1 basis-48">
              <span className="block truncate font-semibold">{p.nombre}</span>
              <span className="text-xs text-marino/60">
                {[vaSuelto(p.unidad) ? UNIDADES[unidadDe(p.unidad)].t.toLowerCase() : null, p.codigo, p.proveedor != null ? (nombreDe.get(p.proveedor) ?? null) : "Sin proveedor", p.actualizado ? `actualizado ${cuando(p.actualizado)}` : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </span>
            {editando ? (
              <CampoPrecio producto={p.id} nombre={p.nombre} precio={p.precio} pendientes={pendientes} />
            ) : (
              <span className={`shrink-0 font-bold ${p.precio == null ? "font-normal text-marino/40" : ""}`}>{p.precio == null ? "sin precio" : plataExacta(p.precio) + porUnidad(p.unidad)}</span>
            )}
          </li>
        ))}
      </ul>
      {lista.length > cuantos ? <BotonVerMas faltan={lista.length - cuantos} alTocar={() => setCuantos((n) => n + 30)} /> : null}
      <BarraGuardar pendientes={pendientes} />
      {!lista.length ? <p className="mt-2 text-sm text-marino/60">No hay productos con esa búsqueda.</p> : null}
    </div>
  );
}
