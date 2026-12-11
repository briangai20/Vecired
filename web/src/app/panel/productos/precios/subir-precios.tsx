"use client";

import { useConCodigo } from "@/components/panel/codigo";
import Link from "next/link";
import { useState, useTransition } from "react";
import { plata } from "@/lib/formato";
import { precioNuevo } from "@/lib/panel/precios";
import { cambiarPrecios } from "../../gestion-acciones";
import { CLAVE_ETIQUETAS } from "../etiquetas/etiquetas";

export type ProductoPrecio = {
  id: number;
  nombre: string;
  precio: number | null;
  marca: string;
  grupo: string;
  proveedor: number | null;
  activo: boolean;
  costo: number | null;
};

const RAPIDOS = [5, 10, 15, 20, 30];
const REDONDEOS = [
  { valor: 1, texto: "Sin redondear" },
  { valor: 10, texto: "A $10" },
  { valor: 50, texto: "A $50" },
  { valor: 100, texto: "A $100" },
];
const DE_A = 30; // filas que se ven al principio

export function SubirPrecios({
  comercioId,
  productos,
  proveedores,
  proveedorInicial,
}: {
  comercioId: number;
  productos: ProductoPrecio[];
  proveedores: { id: number; nombre: string }[];
  proveedorInicial: string;
}) {
  const [proveedor, setProveedor] = useState(proveedorInicial);
  const [grupo, setGrupo] = useState("");
  const [marca, setMarca] = useState("");
  const [soloVisibles, setSoloVisibles] = useState(false);
  const [porcentaje, setPorcentaje] = useState("");
  const [paso, setPaso] = useState(10);
  const [fuera, setFuera] = useState<Set<number>>(new Set());
  const [verTodos, setVerTodos] = useState(false);
  const [aviso, setAviso] = useState<{ texto: string; error?: boolean } | null>(null);
  // Cuántos cambiaron de precio: para ofrecer imprimirles las etiquetas nuevas.
  const [paraEtiquetas, setParaEtiquetas] = useState(0);
  const [deshacer, setDeshacer] = useState<{ id: number; precio: number }[] | null>(null);
  const [trabajando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const grupos = [...new Set(productos.map((p) => p.grupo).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es"));
  const marcas = [...new Set(productos.map((p) => p.marca).filter(Boolean))].sort((x, y) => x.localeCompare(y, "es"));
  const hayProveedor = productos.some((p) => p.proveedor != null);

  const enAlcance = productos.filter(
    (p) =>
      (!proveedor || (proveedor === "sin" ? p.proveedor == null || !proveedores.some((pv) => pv.id === p.proveedor) : p.proveedor === Number(proveedor))) &&
      (!grupo || p.grupo === grupo) &&
      (!marca || p.marca === marca) &&
      (!soloVisibles || p.activo),
  );
  const conPrecio = enAlcance.filter((p): p is ProductoPrecio & { precio: number } => p.precio != null);
  const sinPrecio = enAlcance.length - conPrecio.length;

  const pct = Number(porcentaje.replace(",", "."));
  const pctOk = porcentaje.trim() !== "" && Number.isFinite(pct) && pct > -90 && pct <= 500 && pct !== 0;
  const filas = conPrecio.map((p) => ({
    ...p,
    nuevo: pctOk ? precioNuevo(p.precio, pct, paso) : p.precio,
  }));
  const cambios = filas.filter((f) => !fuera.has(f.id) && f.nuevo !== f.precio);
  const bajoCosto = cambios.filter((f) => f.costo != null && f.nuevo < f.costo).length;
  const diferencia = cambios.reduce((t, f) => t + f.nuevo - f.precio, 0);

  function alternar(id: number) {
    setFuera((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function guardar(lista: { id: number; precio: number }[], esDeshacer = false) {
    setAviso(null);
    empezar(async () => {
      const r = await conCodigo(() => cambiarPrecios(lista));
      if (r.error) {
        setAviso({ texto: r.error, error: true });
        if (!esDeshacer && r.antes?.length) setDeshacer(r.antes);
        return;
      }
      if (esDeshacer) {
        setDeshacer(null);
        setParaEtiquetas(0);
        setAviso({ texto: "Listo: los precios volvieron a como estaban." });
        return;
      }
      setDeshacer(r.antes?.length ? r.antes : null);
      setAviso({ texto: r.ok ?? "Listo." });
      try {
        sessionStorage.setItem(`${CLAVE_ETIQUETAS}-${comercioId}`, JSON.stringify(lista.map((c) => c.id)));
        setParaEtiquetas(lista.length);
      } catch {}
      setPorcentaje("");
      setFuera(new Set());
    });
  }

  const elegir = "campo mt-1 w-full";
  const visibles = verTodos ? filas : filas.slice(0, DE_A);

  return (
    <div className="grid gap-4">
      <section className="caja p-4 sm:p-5">
        <h2 className="text-base font-bold">1. Qué productos</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {hayProveedor || proveedores.length ? (
            <label className="text-sm font-semibold">
              Proveedor
              <select value={proveedor} onChange={(e) => setProveedor(e.target.value)} className={elegir}>
                <option value="">Todos</option>
                {proveedores.map((pv) => (
                  <option key={pv.id} value={pv.id}>
                    {pv.nombre}
                  </option>
                ))}
                <option value="sin">Sin proveedor</option>
              </select>
            </label>
          ) : null}
          {grupos.length ? (
            <label className="text-sm font-semibold">
              Grupo
              <select value={grupo} onChange={(e) => setGrupo(e.target.value)} className={elegir}>
                <option value="">Todos</option>
                {grupos.map((g) => (
                  <option key={g}>{g}</option>
                ))}
              </select>
            </label>
          ) : null}
          {marcas.length ? (
            <label className="text-sm font-semibold">
              Marca
              <select value={marca} onChange={(e) => setMarca(e.target.value)} className={elegir}>
                <option value="">Todas</option>
                {marcas.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={soloVisibles} onChange={(e) => setSoloVisibles(e.target.checked)} className="h-4 w-4" />
          Solo los que se ven en la web (sin los pausados)
        </label>
        <p className="mt-2 text-xs text-marino/60">
          {conPrecio.length === 1 ? "1 producto" : `${conPrecio.length} productos`} con precio
          {sinPrecio ? ` · ${sinPrecio} sin precio (no se tocan)` : ""}
        </p>
      </section>

      <section className="caja p-4 sm:p-5">
        <h2 className="text-base font-bold">2. Cuánto</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold">
            Porcentaje
            <span className="mt-1 flex items-center gap-1.5">
              <input inputMode="decimal" value={porcentaje} onChange={(e) => setPorcentaje(e.target.value)} placeholder="10" className="campo w-24" aria-label="Porcentaje" aria-describedby="pista-porcentaje" />
              <span className="text-base font-bold">%</span>
            </span>
          </label>
          <div className="flex flex-wrap gap-1.5">
            {RAPIDOS.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPorcentaje(String(n))}
                className={`rounded-full border px-3 py-1.5 text-sm font-semibold ${pct === n ? "border-marino bg-marino text-white" : "border-marino/20 bg-white hover:bg-marino/5"}`}
              >
                +{n}%
              </button>
            ))}
          </div>
        </div>
        <p id="pista-porcentaje" className="mt-1.5 text-xs text-marino/60">
          Para bajar, poné el número con un menos adelante (por ejemplo, -10).
        </p>
        <fieldset className="mt-3">
          <legend className="text-sm font-semibold">Redondear</legend>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {REDONDEOS.map((r) => (
              <label
                key={r.valor}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold ${paso === r.valor ? "border-marino bg-marino text-white" : "border-marino/20 bg-white hover:bg-marino/5"}`}
              >
                <input type="radio" name="redondeo" value={r.valor} checked={paso === r.valor} onChange={() => setPaso(r.valor)} className="sr-only" />
                {r.texto}
              </label>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-marino/60">Si sube, redondea para arriba ($1.234 → $1.240 con “A $10”).</p>
        </fieldset>
      </section>

      {aviso ? (
        <div
          role="status"
          className={`flex flex-wrap items-center gap-3 rounded-xl border-l-4 px-3 py-2 text-sm ${aviso.error ? "border-[#b42318] bg-[#b42318]/10" : "border-[#15803d] bg-[#15803d]/10"}`}
        >
          <span className="min-w-0 flex-1">{aviso.texto}</span>
          {paraEtiquetas && !aviso.error ? (
            <Link href="/panel/productos/etiquetas?de=precios" className="boton rounded-lg px-3 py-1.5 font-semibold">
              Imprimir {paraEtiquetas === 1 ? "su etiqueta" : `las ${paraEtiquetas} etiquetas`}
            </Link>
          ) : null}
          {deshacer ? (
            <button
              type="button"
              disabled={trabajando}
              onClick={() => guardar(deshacer, true)}
              className="rounded-lg border border-marino/25 bg-white px-3 py-1.5 font-semibold hover:bg-marino/5 disabled:opacity-60"
            >
              {trabajando ? "Volviendo…" : "Deshacer"}
            </button>
          ) : null}
        </div>
      ) : null}

      <section className="caja p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold">3. Cómo queda</h2>
            <p className="text-xs text-marino/60">
              {pctOk ? `${cambios.length === 1 ? "Cambia 1 precio" : `Cambian ${cambios.length} precios`}. Destildá los que no quieras tocar.` : "Elegí un porcentaje para ver los precios nuevos."}
            </p>
          </div>
          <button
            type="button"
            disabled={!pctOk || !cambios.length || trabajando}
            onClick={() => guardar(cambios.map((f) => ({ id: f.id, precio: f.nuevo })))}
            className="boton rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
          >
            {trabajando ? "Guardando…" : cambios.length && pctOk ? `Cambiar ${cambios.length} ${cambios.length === 1 ? "precio" : "precios"}` : "Cambiar precios"}
          </button>
        </div>

        {pctOk && bajoCosto ? (
          <p className="mt-3 rounded-xl bg-[#b42318]/10 px-3 py-2 text-sm text-[#b42318]">
            ⚠️ {bajoCosto === 1 ? "1 producto queda" : `${bajoCosto} productos quedan`} por debajo de lo que te costó (según Compras).
          </p>
        ) : null}

        {filas.length ? (
          <ul className="mt-3 divide-y divide-marino/10">
            {visibles.map((f) => {
              const tocado = !fuera.has(f.id);
              const bajo = pctOk && tocado && f.costo != null && f.nuevo < f.costo;
              return (
                <li key={f.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" checked={tocado} onChange={() => alternar(f.id)} disabled={!pctOk} className="h-4 w-4 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${tocado ? "" : "text-marino/45"}`}>
                        {f.nombre}
                        {f.activo ? null : <span className="ml-1.5 text-xs font-normal text-marino/50">(pausado)</span>}
                      </span>
                      {bajo ? <span className="block text-xs text-[#b42318]">Te costó {plata(f.costo)}</span> : null}
                    </span>
                    <span className="shrink-0 text-right text-sm tabular-nums">
                      {pctOk && tocado && f.nuevo !== f.precio ? (
                        <>
                          <span className="block text-xs text-marino/50 line-through">{plata(f.precio)}</span>
                          <b className={bajo ? "text-[#b42318]" : ""}>{plata(f.nuevo)}</b>
                        </>
                      ) : (
                        <span className={tocado ? "" : "text-marino/45"}>{plata(f.precio)}</span>
                      )}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-marino/65">No hay productos con precio que coincidan con lo que elegiste.</p>
        )}
        {!verTodos && filas.length > DE_A ? (
          <button type="button" onClick={() => setVerTodos(true)} className="mt-2 text-sm font-semibold text-marino underline">
            Ver los {filas.length}
          </button>
        ) : null}
        {pctOk && cambios.length ? (
          <p className="mt-3 border-t border-marino/10 pt-3 text-xs text-marino/60">
            Si vendieras una unidad de cada uno, serían {plata(Math.abs(diferencia))} {diferencia >= 0 ? "más" : "menos"}. Las ofertas con precio fijo no cambian.
          </p>
        ) : null}
      </section>
    </div>
  );
}
