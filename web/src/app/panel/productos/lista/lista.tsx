"use client";

import { useState } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";

import { buscarCorrigiendo } from "@/lib/busqueda";
import { armarLista, precioLista } from "@/lib/panel/lista-precios";
import { porUnidad } from "@/lib/panel/peso";

type Producto = {
  id: number;
  nombre: string;
  precio: number;
  unidad: string;
  marca: string;
  medida: string;
  grupo: string;
  codigo: string | null;
  proveedor: number | null;
  sinStock: boolean;
  oferta: number | null;
  promo: string | null;
};

const DE_A = 60; // filas que se ven al principio
// Más o menos hasta dónde WhatsApp abre bien un mensaje armado desde un enlace.
const LARGO_ENLACE = 4000;

export function ListaPrecios({
  comercio,
  enlace,
  fecha,
  productos,
  proveedores,
  clientes,
}: {
  comercio: string;
  enlace: string;
  fecha: string;
  productos: Producto[];
  proveedores: { id: number; nombre: string }[];
  clientes: { id: number; nombre: string; telefono: string }[];
}) {
  const [buscar, setBuscar] = useState("");
  const [proveedor, setProveedor] = useState("");
  const [grupo, setGrupo] = useState("");
  const [sacados, setSacados] = useState<Set<number>>(new Set());
  const [verTodos, setVerTodos] = useState(false);
  const [conSinStock, setConSinStock] = useState(false);
  const [conOfertas, setConOfertas] = useState(true);
  const [conEnlace, setConEnlace] = useState(true);
  const hayGrupos = productos.some((p) => p.grupo);
  const [agrupar, setAgrupar] = useState(hayGrupos);
  const [saludo, setSaludo] = useState(`¡Hola! Te paso la lista de precios de ${comercio}. Cualquier consulta, escribime.`);
  const [cliente, setCliente] = useState("");
  const [copiado, setCopiado] = useState(false);

  const grupos = [...new Set(productos.map((p) => p.grupo).filter(Boolean))].sort((a, b) => a.localeCompare(b, "es"));
  const { lista: filtrados, ...hallado } = buscarCorrigiendo(
    productos.filter(
      (p) =>
        (conSinStock || !p.sinStock) &&
        (!proveedor || String(p.proveedor) === proveedor) &&
        (!grupo || p.grupo === grupo),
    ),
    (p) => `${p.nombre} ${p.marca} ${p.medida} ${p.codigo ?? ""}`,
    buscar,
  );
  const visibles = verTodos ? filtrados : filtrados.slice(0, DE_A);
  const enLista = filtrados.filter((p) => !sacados.has(p.id));

  const texto = enLista.length
    ? armarLista(
        enLista.map((p) => ({ nombre: p.nombre, medida: p.medida, grupo: p.grupo, precio: p.precio, unidad: p.unidad, oferta: conOfertas ? p.oferta : null, promo: conOfertas ? p.promo : null })),
        { comercio, fecha, saludo, agrupar, enlace: conEnlace ? enlace : null },
      )
    : "";
  const largo = encodeURIComponent(texto).length > LARGO_ENLACE;
  const elCliente = clientes.find((c) => String(c.id) === cliente);

  const alternar = (id: number) =>
    setSacados((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setCopiado(false);
    }
  }

  const casilla = "h-4 w-4 accent-marino";
  // Con la tablet acostada (o una compu chica) va en una columna: en dos quedaba angosta.
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[1fr_24rem]">
      <ColumnaPegajosa desde="xl">
        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">1. Qué productos van</h2>
          <p className="mt-0.5 text-xs text-marino/60">Van los activos con precio. Filtrá por rubro o proveedor, o destildá los que no quieras mandar.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <ConVoz className="sm:col-span-2">
              <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar por nombre, marca o código" aria-label="Buscar producto" className="campo pr-12" />
            </ConVoz>
            {grupos.length ? (
              <select value={grupo} onChange={(e) => setGrupo(e.target.value)} aria-label="Rubro" className="campo">
                <option value="">Todos los rubros</option>
                {grupos.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            ) : null}
            {proveedores.length ? (
              <select value={proveedor} onChange={(e) => setProveedor(e.target.value)} aria-label="Proveedor" className="campo">
                <option value="">Todos los proveedores</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={conSinStock} onChange={(e) => setConSinStock(e.target.checked)} className={casilla} />
            Incluir los que no tienen stock
          </label>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-marino/70">
            <span>
              {enLista.length} de {filtrados.length} {filtrados.length === 1 ? "producto" : "productos"} en la lista
            </span>
            <span className="flex gap-3">
              <button type="button" onClick={() => setSacados(new Set())} className="font-semibold underline">
                Tildar todos
              </button>
              <button type="button" onClick={() => setSacados(new Set(filtrados.map((p) => p.id)))} className="font-semibold underline">
                Destildar todos
              </button>
            </span>
          </div>
          {hallado.aprox ? <AvisoCorreccion q={buscar} corregida={hallado.corregida} alCorregir={setBuscar} /> : null}
          {filtrados.length ? (
            <ul className="mt-2 divide-y divide-marino/10 text-sm">
              {visibles.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 py-2">
                    <input type="checkbox" checked={!sacados.has(p.id)} onChange={() => alternar(p.id)} className={casilla} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{p.nombre}</span>
                      <span className="text-xs text-marino/55">
                        {[p.grupo, p.medida, p.sinStock ? "sin stock" : ""].filter(Boolean).join(" · ")}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      {conOfertas && p.oferta != null && p.oferta < p.precio ? (
                        <>
                          <span className="block text-xs text-marino/50 line-through">{precioLista(p.precio)}</span>
                          <span className="font-bold text-naranja-vivo">{precioLista(p.oferta) + porUnidad(p.unidad)}</span>
                        </>
                      ) : (
                        <span className="font-semibold">{precioLista(p.precio) + porUnidad(p.unidad)}</span>
                      )}
                      {conOfertas && p.promo ? <span className="block text-[11px] font-semibold text-naranja-vivo">{p.promo}</span> : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-marino/65">No hay productos con ese filtro.</p>
          )}
          {filtrados.length > visibles.length ? (
            <button type="button" onClick={() => setVerTodos(true)} className="mt-2 text-sm font-semibold underline">
              Ver los {filtrados.length} productos
            </button>
          ) : null}
        </section>
      </ColumnaPegajosa>

      <ColumnaPegajosa desde="xl" className="space-y-4">
        <section className="caja space-y-3 p-4 sm:p-5">
          <h2 className="text-base font-bold">2. Cómo sale</h2>
          <label className="block text-xs font-semibold text-marino/70">
            Mensaje de arriba
            <textarea value={saludo} onChange={(e) => setSaludo(e.target.value)} maxLength={300} rows={3} className="campo mt-1 w-full py-2 text-sm font-normal" />
          </label>
          <div className="space-y-1.5 text-sm">
            {hayGrupos ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={agrupar} onChange={(e) => setAgrupar(e.target.checked)} className={casilla} />
                Separar por rubro
              </label>
            ) : null}
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={conOfertas} onChange={(e) => setConOfertas(e.target.checked)} className={casilla} />
              Marcar las ofertas de hoy 🔥
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={conEnlace} onChange={(e) => setConEnlace(e.target.checked)} className={casilla} />
              Agregar el enlace a tu página de VeciRed
            </label>
          </div>
        </section>

        <section className="caja space-y-3 p-4 sm:p-5">
          <h2 className="text-base font-bold">3. Mandala</h2>
          {texto ? (
            <>
              <pre className="max-h-80 overflow-y-auto rounded-xl bg-[#e7f6e2] p-3 font-sans text-[13px] leading-snug whitespace-pre-wrap text-[#111b21]" aria-label="Así se ve la lista">
                {texto}
              </pre>
              {largo ? (
                <p className="rounded-xl bg-[#b45309]/10 px-3 py-2 text-xs text-[#92400e]">
                  La lista es larga: si WhatsApp no la abre entera, usá <b>Copiar</b> y pegala en el chat, o filtrá por rubro y mandala en partes.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={copiar} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
                  {copiado ? "✓ Copiada" : "Copiar"}
                </button>
                <BotonWhatsapp telefono={null} texto={texto} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
                  Mandar por WhatsApp
                </BotonWhatsapp>
              </div>
              <p className="text-xs text-marino/60">Se abre WhatsApp para que elijas a quién (o a un grupo). También la podés pegar en tu estado.</p>
              {clientes.length ? (
                <div className="border-t border-marino/10 pt-3">
                  <label className="block text-xs font-semibold text-marino/70">
                    O directo a un cliente
                    <select value={cliente} onChange={(e) => setCliente(e.target.value)} className="campo mt-1 w-full py-2 font-normal">
                      <option value="">Elegí el cliente</option>
                      {clientes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </select>
                  </label>
                  {elCliente ? (
                    <BotonWhatsapp telefono={elCliente.telefono} texto={texto} className="boton mt-2 inline-block rounded-xl px-4 py-2.5 text-sm font-semibold">
                      Mandársela a {elCliente.nombre.split(" ")[0]}
                    </BotonWhatsapp>
                  ) : null}
                </div>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-marino/65">Tildá al menos un producto.</p>
          )}
        </section>
      </ColumnaPegajosa>
    </div>
  );
}
