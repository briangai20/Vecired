"use client";

import { useState, useSyncExternalStore } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { barras, codigoDeBarras } from "@/lib/panel/codigo-barras";
import { porUnidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

export type ProductoEtiqueta = {
  id: number;
  nombre: string;
  precio: number;
  unidad: string;
  marca: string;
  medida: string;
  grupo: string;
  codigo: string | null;
  proveedor: number | null;
  activo: boolean;
};

// Los productos a los que se les cambió el precio en "Subir precios" (los deja ahí subir-precios.tsx).
export const CLAVE_ETIQUETAS = "vecired-etiquetas";
const nada = () => () => {};

// Medidas en milímetros: entran 3 × 7 chicas o 2 × 5 grandes en una hoja A4.
const TAMANOS = {
  chica: { texto: "Chicas (21 por hoja)", ancho: 63, alto: 38 },
  grande: { texto: "Grandes (10 por hoja)", ancho: 95, alto: 55 },
} as const;
type Tamano = keyof typeof TAMANOS;
const MAX_COPIAS = 50;
const DE_A = 60; // filas que se ven al principio

// Precio para la góndola: sin centavos si es redondo.
const precioEtiqueta = (n: number) => "$ " + n.toLocaleString("es-AR", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const cm = (mm: number) => (mm / 10).toLocaleString("es-AR");

export function Etiquetas({
  comercio,
  productos,
  proveedores,
  deSubirPrecios,
  fecha,
}: {
  comercio: { id: number; nombre: string };
  productos: ProductoEtiqueta[];
  proveedores: { id: number; nombre: string }[];
  deSubirPrecios: boolean;
  fecha: string;
}) {
  // Los que llegaron de "Subir precios" (guardados en esta pestaña).
  const guardados = useSyncExternalStore(
    nada,
    () => sessionStorage.getItem(`${CLAVE_ETIQUETAS}-${comercio.id}`),
    () => null,
  );
  const [propios, setPropios] = useState<Map<number, number> | null>(null);
  const deAntes = (() => {
    if (!deSubirPrecios || !guardados) return null;
    try {
      const ids = new Set((JSON.parse(guardados) as number[]).map(Number));
      return new Map(productos.filter((p) => ids.has(p.id)).map((p) => [p.id, 1]));
    } catch {
      return null;
    }
  })();
  const elegidos = propios ?? deAntes ?? new Map<number, number>();

  const [buscar, setBuscar] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [grupo, setGrupo] = useState("");
  const [soloElegidos, setSoloElegidos] = useState(false);
  const [verTodos, setVerTodos] = useState(false);
  const [tamano, setTamano] = useState<Tamano>("chica");
  const [conCodigo, setConCodigo] = useState(true);
  const [conFecha, setConFecha] = useState(true);
  const [conComercio, setConComercio] = useState(false);

  const grupos = [...new Set(productos.map((p) => p.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const { lista: filtrados, ...hallado } = buscarCorrigiendo(
    productos.filter(
      (p) =>
        (!soloElegidos || elegidos.has(p.id)) &&
        (!proveedor || String(p.proveedor) === proveedor) &&
        (!grupo || p.grupo === grupo),
    ),
    (p) => `${p.nombre} ${p.marca} ${p.medida} ${p.codigo ?? ""}`,
    buscar,
  );
  const visibles = verTodos ? filtrados : filtrados.slice(0, DE_A);

  const cambiar = (f: (m: Map<number, number>) => void) => {
    const m = new Map(elegidos);
    f(m);
    setPropios(m);
  };
  const alternar = (id: number) => cambiar((m) => (m.has(id) ? m.delete(id) : m.set(id, 1)));
  const copias = (id: number, n: number) => cambiar((m) => m.set(id, Math.min(MAX_COPIAS, Math.max(1, Math.round(n) || 1))));

  // La hoja: en el orden de la lista, cada producto tantas veces como copias.
  const hoja = productos.flatMap((p) => Array.from({ length: elegidos.get(p.id) ?? 0 }, (_, i) => ({ p, clave: `${p.id}-${i}` })));
  const t = TAMANOS[tamano];
  const porHoja = Math.floor(194 / t.ancho) * Math.floor(281 / t.alto);
  const hojas = Math.ceil(hoja.length / porHoja);
  const [a, m, d] = fecha.split("-");
  const fechaCorta = `${Number(d)}/${Number(m)}/${a.slice(2)}`;

  const casilla = "h-4 w-4 accent-marino";
  return (
    <div className="grid gap-4">
      {/* Hoja A4 con márgenes chicos: las etiquetas se recortan por la línea punteada. */}
      <style>{"@page { size: A4; margin: 8mm; }"}</style>

      {/* Con la tablet acostada (o una compu chica) va en una columna: en dos quedaba angosta. */}
      <div className="grid gap-4 xl:grid-cols-[1fr_20rem] print:hidden">
        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">1. Elegí los productos</h2>
          {deAntes?.size && !propios ? (
            <p className="mt-2 rounded-lg bg-[#15803d]/10 px-3 py-2 text-sm">
              Ya están elegidos los {deAntes.size === 1 ? "1 producto" : `${deAntes.size} productos`} a los que les cambiaste el precio.
            </p>
          ) : null}
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <ConVoz className="sm:col-span-3">
              <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar por nombre, marca o código" aria-label="Buscar producto" className="campo pr-12" />
            </ConVoz>
            <select value={proveedor} onChange={(e) => setProveedor(e.target.value)} aria-label="Proveedor" className="campo">
              <option value="">Todos los proveedores</option>
              {proveedores.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nombre}
                </option>
              ))}
            </select>
            <select value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Grupo" className="campo">
              <option value="">Todos los grupos</option>
              {grupos.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={soloElegidos} onChange={(e) => setSoloElegidos(e.target.checked)} className={casilla} />
              Ver solo los elegidos
            </label>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={() => cambiar((mm) => filtrados.forEach((p) => mm.has(p.id) || mm.set(p.id, 1)))} disabled={!filtrados.length} className="rounded-lg border border-marino/20 bg-white px-3 py-1.5 font-semibold hover:bg-marino/5 disabled:opacity-50">
              Elegir {filtrados.length === productos.length ? "todos" : `los ${filtrados.length} de la lista`}
            </button>
            <button type="button" onClick={() => setPropios(new Map())} disabled={!elegidos.size} className="rounded-lg border border-marino/20 bg-white px-3 py-1.5 font-semibold hover:bg-marino/5 disabled:opacity-50">
              Sacar todos
            </button>
            <span className="text-marino/60">{elegidos.size === 1 ? "1 elegido" : `${elegidos.size} elegidos`}</span>
          </div>

          {hallado.aprox ? <AvisoCorreccion q={buscar} corregida={hallado.corregida} alCorregir={setBuscar} /> : null}
          {filtrados.length ? (
            <ul className="mt-3 divide-y divide-marino/10 text-sm">
              {visibles.map((p) => {
                const n = elegidos.get(p.id);
                return (
                  <li key={p.id} className="flex items-center gap-3 py-1.5">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                      <input type="checkbox" checked={n != null} onChange={() => alternar(p.id)} className={casilla} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{p.nombre}</span>
                        <span className="block truncate text-xs text-marino/55">
                          {[p.marca, p.medida, p.codigo].filter(Boolean).join(" · ") || "Sin código"}
                          {p.activo ? "" : " · oculto en la web"}
                        </span>
                      </span>
                      <b className="shrink-0">{precioEtiqueta(p.precio) + porUnidad(p.unidad)}</b>
                    </label>
                    {n != null ? (
                      <label className="flex shrink-0 items-center gap-1 text-xs text-marino/70">
                        <input type="number" min={1} max={MAX_COPIAS} value={n} onChange={(e) => copias(p.id, Number(e.target.value))} aria-label={`Copias de ${p.nombre}`} className="campo w-14 px-2 py-1 text-center" />
                        <span className="hidden sm:inline">copias</span>
                      </label>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-marino/60">{productos.length ? "No hay productos con esa búsqueda." : "Todavía no tenés productos con precio."}</p>
          )}
          {filtrados.length > visibles.length ? (
            <button type="button" onClick={() => setVerTodos(true)} className="mt-2 text-sm font-semibold underline">
              Ver los {filtrados.length} productos
            </button>
          ) : null}
        </section>

        <section className="caja h-fit p-4 sm:p-5 xl:sticky xl:top-5">
          <h2 className="text-base font-bold">2. Cómo las querés</h2>
          <fieldset className="mt-3 grid gap-2 text-sm">
            <legend className="sr-only">Tamaño</legend>
            {(Object.keys(TAMANOS) as Tamano[]).map((k) => (
              <label key={k} className="flex items-center gap-2">
                <input type="radio" name="tamano" checked={tamano === k} onChange={() => setTamano(k)} className={casilla} />
                {TAMANOS[k].texto}
                <span className="text-xs text-marino/55">
                  {cm(TAMANOS[k].ancho)} × {cm(TAMANOS[k].alto)} cm
                </span>
              </label>
            ))}
          </fieldset>
          <div className="mt-3 grid gap-2 border-t border-marino/10 pt-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={conCodigo} onChange={(e) => setConCodigo(e.target.checked)} className={casilla} />
              Código de barras (si el producto tiene código)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={conFecha} onChange={(e) => setConFecha(e.target.checked)} className={casilla} />
              Fecha del precio ({fechaCorta})
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={conComercio} onChange={(e) => setConComercio(e.target.checked)} className={casilla} />
              Nombre del comercio
            </label>
          </div>
          <button type="button" onClick={() => window.print()} disabled={!hoja.length} className="boton mt-4 w-full rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50">
            Imprimir {hoja.length ? `${hoja.length} ${hoja.length === 1 ? "etiqueta" : "etiquetas"}` : "etiquetas"}
          </button>
          <p className="mt-2 text-xs text-marino/60">
            {hoja.length ? `${hojas === 1 ? "Es 1 hoja A4" : `Son ${hojas} hojas A4`}. ` : ""}En la ventana de impresión elegí tamaño A4 y escala 100% (sin “ajustar a la página”). También podés guardarla en PDF.
          </p>
        </section>
      </div>

      <section className="caja p-4 sm:p-5 print:border-0 print:bg-transparent print:p-0 print:shadow-none">
        <h2 className="text-base font-bold print:hidden">3. Así salen</h2>
        {hoja.length ? (
          <div className="mt-3 overflow-x-auto print:mt-0 print:overflow-visible">
            {/* En el celular se ve achicada para ver la hoja entera; se imprime en tamaño real. */}
            <div className="w-[194mm] bg-white leading-none text-black max-sm:[zoom:0.42] print:[zoom:1]">
              {hoja.map(({ p, clave }) => (
                <Etiqueta key={clave} p={p} tamano={tamano} conCodigo={conCodigo} fecha={conFecha ? fechaCorta : null} comercio={conComercio ? comercio.nombre : null} />
              ))}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-sm text-marino/60 print:hidden">Elegí al menos un producto para ver las etiquetas.</p>
        )}
      </section>
    </div>
  );
}

function Etiqueta({ p, tamano, conCodigo, fecha, comercio }: { p: ProductoEtiqueta; tamano: Tamano; conCodigo: boolean; fecha: string | null; comercio: string | null }) {
  const t = TAMANOS[tamano];
  const grande = tamano === "grande";
  const codigo = conCodigo ? codigoDeBarras(p.codigo) : null;
  const detalle = [p.marca, p.medida].filter(Boolean).join(" · ");
  return (
    <div
      className="inline-flex flex-col overflow-hidden border border-dashed border-black/40 align-top break-inside-avoid"
      style={{ width: `${t.ancho}mm`, height: `${t.alto}mm`, padding: grande ? "3mm 4mm" : "2mm 2.5mm" }}
    >
      <p className={`line-clamp-2 font-bold leading-tight ${grande ? "text-[13pt]" : "text-[9pt]"}`}>{p.nombre}</p>
      {detalle ? <p className={`truncate leading-tight text-black/70 ${grande ? "text-[9pt]" : "text-[6.5pt]"}`}>{detalle}</p> : null}
      <p className={`mt-auto font-black leading-none tracking-tight ${grande ? "text-[32pt]" : "text-[20pt]"}`}>
        {precioEtiqueta(p.precio)}
        {vaSuelto(p.unidad) ? <span className={grande ? "text-[13pt]" : "text-[9pt]"}> {UNIDADES[unidadDe(p.unidad)].t.toLowerCase()}</span> : null}
      </p>
      <div className="mt-1 flex items-end justify-between gap-2">
        {codigo ? <Barras codigo={codigo} alto={grande ? 11 : 7} ancho={grande ? 52 : 36} /> : <span />}
        <span className={`text-right leading-tight text-black/60 ${grande ? "text-[8pt]" : "text-[6pt]"}`}>
          {comercio ? <span className="block max-w-[24mm] truncate">{comercio}</span> : null}
          {fecha ? <span className="block">Precio al {fecha}</span> : null}
        </span>
      </div>
    </div>
  );
}

// El código dibujado (con un margen blanco a los costados para que lo lea la pistola).
function Barras({ codigo, alto, ancho }: { codigo: NonNullable<ReturnType<typeof codigoDeBarras>>; alto: number; ancho: number }) {
  const margen = 10;
  const total = codigo.modulos.length + margen * 2;
  return (
    <span className="block shrink-0" style={{ width: `${ancho}mm` }}>
      <svg viewBox={`0 0 ${total} 30`} preserveAspectRatio="none" shapeRendering="crispEdges" role="img" aria-label={`Código ${codigo.texto}`} style={{ display: "block", width: "100%", height: `${alto}mm` }}>
        {barras(codigo.modulos).map((b) => (
          <rect key={b.x} x={b.x + margen} y={0} width={b.ancho} height={30} fill="#000" />
        ))}
      </svg>
      <span className="block text-center font-mono text-[6pt] leading-tight tracking-wider">{codigo.texto}</span>
    </span>
  );
}
