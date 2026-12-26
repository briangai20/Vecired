"use client";

import { useMemo, useState, useTransition } from "react";
import { borrarReceta, deshacerTanda, elaborarTanda, guardarReceta } from "@/app/panel/gestion-acciones";
import { ConVoz } from "@/components/con-voz";
import { useConCodigo } from "@/components/panel/codigo";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { plata, plataExacta } from "@/lib/formato";
import { filtrarCantidad, leerCantidad, porUnidad, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";
import { alcanzaPara, costoReceta, margenDe, textoFaltantes, usos, type FormaReceta, type Insumo, type Receta } from "@/lib/panel/recetas";

type Producto = Insumo & { texto: string; precio: number | null };
type Tanda = { id: number; nombre: string; cantidad: number; unidad: string; costo: number | null; fecha: string; deshecha: boolean };
type Aviso = { ok: boolean; texto: string } | null;

const boton = "rounded-xl border border-(--t-borde) px-3 py-2 text-sm font-semibold hover:bg-(--t-capa-2) disabled:opacity-70";
const enCampo = (n: number) => String(n).replace(".", ",");

const Mensaje = ({ aviso }: { aviso: Aviso }) => (
  <span role="status" aria-live="polite" className="min-w-0 text-sm">
    {aviso ? <span className={`font-semibold break-words ${aviso.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>{aviso.ok ? "✔ " : "✖ "}{aviso.texto}</span> : null}
  </span>
);

export function Recetas({ productos, recetas, tandas }: { productos: Producto[]; recetas: Receta[]; tandas: Tanda[] }) {
  const [editando, setEditando] = useState<number | "nueva" | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const conReceta = new Set(recetas.map((r) => r.producto));
  const alVender = new Set(recetas.filter((r) => r.forma === "venta").map((r) => r.producto));
  const lista = recetas.filter((r) => porId.has(r.producto)).sort((x, y) => porId.get(x.producto)!.nombre.localeCompare(porId.get(y.producto)!.nombre, "es"));
  const terminar = (texto?: string) => {
    setEditando(null);
    if (texto) setAviso({ ok: true, texto });
  };

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {editando !== "nueva" ? (
          <button type="button" onClick={() => { setEditando("nueva"); setAviso(null); }} className="boton rounded-xl px-4 py-2 text-sm font-semibold">
            Nueva receta
          </button>
        ) : null}
        <Mensaje aviso={aviso} />
      </div>

      {editando === "nueva" ? (
        <section className="caja mb-5 p-4 sm:p-5">
          <h2 className="text-lg font-black">Nueva receta</h2>
          <Editor productos={productos} porId={porId} conReceta={conReceta} alVender={alVender} alTerminar={terminar} />
        </section>
      ) : null}

      {lista.length ? (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          {lista.map((r) => (
            <section key={r.producto} className="caja p-4 sm:p-5">
              {editando === r.producto ? (
                <>
                  <h2 className="text-lg font-black break-words">{porId.get(r.producto)!.nombre}</h2>
                  <Editor receta={r} productos={productos} porId={porId} conReceta={conReceta} alVender={alVender} alTerminar={terminar} />
                </>
              ) : (
                <Tarjeta receta={r} producto={porId.get(r.producto)!} porId={porId} alEditar={() => { setEditando(r.producto); setAviso(null); }} />
              )}
            </section>
          ))}
        </div>
      ) : editando !== "nueva" ? (
        <div className="caja p-8 text-center">
          <p className="text-3xl" aria-hidden>🧑‍🍳</p>
          <p className="mt-2 font-semibold">Todavía no cargaste recetas</p>
          <p className="mx-auto mt-1 max-w-lg text-sm text-(--t-suave)">
            Empezá por lo que más vendés. Los ingredientes son productos tuyos con su stock: si alguno no lo vendés suelto (harina, levadura), cargalo igual en Productos y stock y dejalo oculto.
          </p>
        </div>
      ) : null}

      {tandas.length ? <Tandas tandas={tandas} /> : null}
    </>
  );
}

function Tarjeta({ receta, producto, porId, alEditar }: { receta: Receta; producto: Producto; porId: Map<number, Producto>; alEditar: () => void }) {
  const { costo, sinCosto } = costoReceta(receta.items, receta.rinde, porId);
  const margen = margenDe(producto.precio, costo);
  const alcanza = alcanzaPara(receta, porId, producto.unidad);
  // Si después le cambiaron cómo lleva el stock, la receta no hace nada: se avisa.
  const desarmada = receta.forma === "venta" ? producto.exacto : !producto.exacto;
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-lg font-black break-words">{producto.nombre}</h2>
          <p className="text-xs text-(--t-suave)">
            {receta.forma === "venta" ? "Se arma al vender" : `Se elabora antes · hay ${textoCantidad(producto.stock ?? 0, producto.unidad)}`}
          </p>
        </div>
        <button type="button" onClick={alEditar} className="shrink-0 text-sm underline" aria-label={`Editar la receta de ${producto.nombre}`}>
          Editar
        </button>
      </div>

      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
        {[
          ["Te cuesta", costo == null ? "—" : plataExacta(costo) + porUnidad(producto.unidad)],
          ["Lo vendés a", producto.precio == null ? "—" : plata(producto.precio) + porUnidad(producto.unidad)],
          ["Te queda", margen == null ? "—" : `${margen} %`],
        ].map(([t, v]) => (
          <div key={t} className="min-w-0 rounded-xl bg-(--t-capa) px-2 py-2">
            <dt className="text-xs text-(--t-suave)">{t}</dt>
            <dd className={`font-black break-words ${t === "Te queda" && margen != null && margen <= 0 ? "text-[#b42318]" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {sinCosto.length ? (
        <p className="mt-2 text-xs text-(--t-suave)">
          Falta el costo de {sinCosto.join(", ")}: cargalo en Compras para saber cuánto te cuesta.
        </p>
      ) : null}

      <p className="mt-3 text-xs font-bold">{receta.rinde === 1 && !vaSuelto(producto.unidad) ? "Cada uno lleva" : `Para ${textoCantidad(receta.rinde, producto.unidad)}`}</p>
      <ul className="mt-1 text-sm">
        {receta.items.map((i) => {
          const x = porId.get(i.insumo);
          return (
            <li key={i.insumo} className="flex justify-between gap-2">
              <span className="min-w-0 break-words">{x?.nombre ?? "Producto borrado"}</span>
              <span className="shrink-0 text-(--t-suave)">{textoCantidad(i.cantidad, x?.unidad)}</span>
            </li>
          );
        })}
      </ul>
      {alcanza ? (
        <p className={`mt-2 text-sm font-semibold ${alcanza.cuanto <= 0 ? "text-[#b42318]" : ""}`}>
          {alcanza.cuanto <= 0 ? `No alcanza para ninguno: falta ${alcanza.limita}.` : `Alcanza para ${textoCantidad(alcanza.cuanto, producto.unidad)}. Lo primero que se termina: ${alcanza.limita}.`}
        </p>
      ) : null}

      {desarmada ? (
        <p className="mt-3 rounded-xl bg-naranja/10 px-3 py-2 text-sm">
          {receta.forma === "venta" ? "Este producto volvió a tener stock propio, así que los ingredientes no bajan al venderlo." : "Este producto dejó de tener cantidad exacta, así que no se puede elaborar."} Entrá en Editar y guardá la receta para arreglarlo.
        </p>
      ) : receta.forma === "tanda" ? (
        <Elaborar receta={receta} producto={producto} porId={porId} />
      ) : null}
    </>
  );
}

// Anotar una tanda: muestra lo que se va a usar antes de confirmar.
function Elaborar({ receta, producto, porId }: { receta: Receta; producto: Producto; porId: Map<number, Producto> }) {
  const [cuanto, setCuanto] = useState(enCampo(receta.rinde));
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();
  const n = leerCantidad(cuanto, producto.unidad);
  const us = n ? usos(receta, n, porId) : [];
  const faltan = textoFaltantes(us);

  const elaborar = () => {
    if (!n) return setAviso({ ok: false, texto: "Poné cuánto elaboraste." });
    setAviso(null);
    empezar(async () => {
      const r = await conCodigo(() => elaborarTanda(producto.id, n, !!faltan));
      // Se vacía para no anotar dos veces la misma tanda.
      if (!r.error) setCuanto("");
      setAviso(r.error ? { ok: false, texto: r.error } : { ok: true, texto: `Listo: sumaste ${textoCantidad(n, producto.unidad)} al stock.` });
    });
  };

  return (
    <div className="mt-4 border-t border-(--t-borde) pt-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="block text-xs">
          {vaSuelto(producto.unidad) ? `Cuánto elaboraste (${UNIDADES[unidadDe(producto.unidad)].sufijo})` : "Cuántos elaboraste"}
          <input
            value={cuanto}
            onChange={(e) => { setCuanto(filtrarCantidad(e.target.value, producto.unidad)); setAviso(null); }}
            inputMode={vaSuelto(producto.unidad) ? "decimal" : "numeric"}
            aria-label={`Cuánto elaboraste de ${producto.nombre}`}
            className="campo mt-1 block w-32"
          />
        </label>
        <button type="button" onClick={elaborar} disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? "Anotando…" : faltan ? "Anotar igual" : "Anotar la tanda"}
        </button>
      </div>
      {us.length ? (
        <p className="mt-2 text-xs text-(--t-suave)">Usa {us.map((u) => `${textoCantidad(u.usa, u.insumo.unidad)} ${vaSuelto(u.insumo.unidad) ? "de" : "×"} ${u.insumo.nombre}`).join(", ")}.</p>
      ) : null}
      {faltan ? <p className="mt-1 text-xs font-semibold text-[#b42318]">Según tu stock no alcanza: {faltan}. Si lo hiciste igual, ese ingrediente queda en 0.</p> : null}
      <div className="mt-1">
        <Mensaje aviso={aviso} />
      </div>
    </div>
  );
}

function Editor({
  receta,
  productos,
  porId,
  conReceta,
  alVender,
  alTerminar,
}: {
  receta?: Receta;
  productos: Producto[];
  porId: Map<number, Producto>;
  conReceta: Set<number>;
  alVender: Set<number>;
  alTerminar: (texto?: string) => void;
}) {
  const [producto, setProducto] = useState<Producto | null>(receta ? (porId.get(receta.producto) ?? null) : null);
  const [forma, setForma] = useState<FormaReceta | null>(receta?.forma ?? null);
  const [rinde, setRinde] = useState(receta ? enCampo(receta.rinde) : "1");
  const [items, setItems] = useState<{ insumo: number; cantidad: string }[]>(receta?.items.map((i) => ({ insumo: i.insumo, cantidad: enCampo(i.cantidad) })) ?? []);
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, empezar] = useTransition();

  const leidos = items.map((i) => ({ insumo: i.insumo, cantidad: leerCantidad(i.cantidad, porId.get(i.insumo)?.unidad) ?? 0 }));
  const sale = leerCantidad(rinde, producto?.unidad) ?? 0;
  const { costo } = leidos.every((i) => i.cantidad > 0) ? costoReceta(leidos, sale, porId) : { costo: null };
  const margen = margenDe(producto?.precio ?? null, costo);

  function guardar() {
    if (!producto) return setAviso({ ok: false, texto: "Elegí qué producto es." });
    if (!forma) return setAviso({ ok: false, texto: "Elegí cuándo se prepara." });
    if (!sale) return setAviso({ ok: false, texto: "Poné cuánto sale con esta receta." });
    if (!items.length) return setAviso({ ok: false, texto: "Agregá los ingredientes." });
    const vacio = leidos.find((i) => !i.cantidad);
    if (vacio) return setAviso({ ok: false, texto: `Poné cuánto lleva de ${porId.get(vacio.insumo)?.nombre ?? "cada ingrediente"}.` });
    setAviso(null);
    empezar(async () => {
      const r = await guardarReceta(producto.id, forma, sale, leidos);
      if (r.error) return setAviso({ ok: false, texto: r.error });
      alTerminar(`Receta de ${producto.nombre} guardada.`);
    });
  }

  return (
    <div className="mt-3 space-y-4">
      {receta ? null : producto ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
          <b className="min-w-0 break-words">{producto.nombre}</b>
          <button type="button" onClick={() => setProducto(null)} className="shrink-0 text-xs underline">
            Cambiar
          </button>
        </div>
      ) : (
        <Buscador
          etiqueta="¿Qué preparás?"
          ayuda="Tiene que estar cargado en Productos y stock."
          productos={productos.filter((p) => !conReceta.has(p.id) && !items.some((i) => i.insumo === p.id))}
          alElegir={(p) => { setProducto(p); setAviso(null); }}
        />
      )}

      <fieldset>
        <legend className="text-xs">¿Cuándo se prepara?</legend>
        <div className="mt-1 grid gap-2 sm:grid-cols-2">
          {(
            [
              ["venta", "Al venderlo", "Un sándwich, una pizza. Los ingredientes bajan al cobrar."],
              ["tanda", "Antes, por tanda", "Pan, pastas, tortas. Anotás cuánto hiciste y suma a tu stock."],
            ] as const
          ).map(([id, t, d]) => (
            <button
              key={id}
              type="button"
              aria-pressed={forma === id}
              onClick={() => setForma(id)}
              className={`rounded-xl border px-3 py-2 text-left text-sm ${forma === id ? "border-naranja bg-naranja/10" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
            >
              <b className="block">{t}</b>
              <span className="text-xs text-(--t-suave)">{d}</span>
            </button>
          ))}
        </div>
        {forma === "venta" && producto?.exacto ? (
          <p className="mt-2 rounded-xl bg-naranja/10 px-3 py-2 text-xs">
            {producto.nombre} deja de tener stock propio (hoy figura {textoCantidad(producto.stock ?? 0, producto.unidad)}): pasa a depender de sus ingredientes.
          </p>
        ) : forma === "tanda" && producto && !producto.exacto ? (
          <p className="mt-2 rounded-xl bg-naranja/10 px-3 py-2 text-xs">{producto.nombre} pasa a tener stock con cantidad exacta, que arranca en {textoCantidad(producto.stock ?? 0, producto.unidad)}.</p>
        ) : null}
      </fieldset>

      <label className="block text-xs">
        {vaSuelto(producto?.unidad) ? `¿Cuánto sale con estas cantidades? (${UNIDADES[unidadDe(producto?.unidad)].sufijo})` : "¿Cuántos salen con estas cantidades?"}
        <input value={rinde} onChange={(e) => setRinde(filtrarCantidad(e.target.value, producto?.unidad))} inputMode={vaSuelto(producto?.unidad) ? "decimal" : "numeric"} className="campo mt-1 block w-32" />
      </label>

      <div>
        <p className="text-xs">Ingredientes</p>
        {items.length ? (
          <ul className="mt-1 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
            {items.map((i) => {
              const x = porId.get(i.insumo);
              return (
                <li key={i.insumo} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1 break-words">
                    {x?.nombre ?? "Producto borrado"}
                    {x && !x.exacto ? <span className="block text-xs text-(--t-tenue)">Sin cantidad exacta: no baja stock</span> : null}
                  </span>
                  <input
                    value={i.cantidad}
                    onChange={(e) => setItems(items.map((y) => (y.insumo === i.insumo ? { ...y, cantidad: filtrarCantidad(e.target.value, x?.unidad) } : y)))}
                    inputMode={vaSuelto(x?.unidad) ? "decimal" : "numeric"}
                    aria-label={`Cantidad de ${x?.nombre ?? "ingrediente"}`}
                    placeholder={vaSuelto(x?.unidad) ? "0,000" : "0"}
                    className="campo w-20 shrink-0"
                  />
                  <span className="w-5 shrink-0 text-xs text-(--t-suave)">{vaSuelto(x?.unidad) ? UNIDADES[unidadDe(x?.unidad)].sufijo : "u."}</span>
                  <button type="button" onClick={() => setItems(items.filter((y) => y.insumo !== i.insumo))} aria-label={`Sacar ${x?.nombre ?? "ingrediente"}`} className="grid h-9 w-9 shrink-0 place-items-center rounded-lg hover:bg-(--t-capa-2)">
                    ✕
                  </button>
                </li>
              );
            })}
          </ul>
        ) : null}
        <div className="mt-2">
          <Buscador
            etiqueta="Agregar un ingrediente"
            productos={productos.filter((p) => p.id !== producto?.id && !alVender.has(p.id) && !items.some((i) => i.insumo === p.id))}
            alElegir={(p) => setItems([...items, { insumo: p.id, cantidad: vaSuelto(p.unidad) ? "" : "1" }])}
          />
        </div>
        <p className="mt-1 text-xs text-(--t-tenue)">Lo que va por kilo se anota en kilos: 80 gramos es 0,080.</p>
      </div>

      {costo != null && producto ? (
        <p className="rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
          Te cuesta <b>{plataExacta(costo)}{porUnidad(producto.unidad)}</b>
          {producto.precio != null && margen != null ? ` y lo vendés a ${plata(producto.precio)}: te queda el ${margen} %.` : "."}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={guardar} disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? "Guardando…" : "Guardar la receta"}
        </button>
        <button type="button" onClick={() => alTerminar()} className={boton}>
          Volver
        </button>
        {receta && producto ? (
          <button
            type="button"
            disabled={guardando}
            onClick={() => {
              if (!confirm(`¿Borrar la receta de ${producto.nombre}? El producto queda; solo deja de bajar los ingredientes.`)) return;
              empezar(async () => {
                const r = await borrarReceta(producto.id);
                if (r.error) return setAviso({ ok: false, texto: r.error });
                alTerminar(`Borraste la receta de ${producto.nombre}.`);
              });
            }}
            className="rounded-xl px-3 py-2 text-sm font-semibold text-[#b42318] underline"
          >
            Borrar
          </button>
        ) : null}
      </div>
      <Mensaje aviso={aviso} />
    </div>
  );
}

function Buscador({ etiqueta, ayuda, productos, alElegir }: { etiqueta: string; ayuda?: string; productos: Producto[]; alElegir: (p: Producto) => void }) {
  const [busca, setBusca] = useState("");
  const buscando = !!normalizar(busca);
  const hallado = buscarCorrigiendo(productos, (p) => p.texto, busca);
  const encontrados = buscando ? hallado.lista.slice(0, 6) : [];
  const elegir = (p: Producto) => {
    setBusca("");
    alElegir(p);
  };
  return (
    <div>
      <label className="block text-xs">
        {etiqueta}
        <ConVoz className="mt-1">
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              if (encontrados.length === 1 && !hallado.aprox) elegir(encontrados[0]);
            }}
            placeholder="Buscá el producto…"
            className="campo pr-12"
          />
        </ConVoz>
      </label>
      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="mt-1" /> : null}
      {encontrados.length ? (
        <ul className="mt-1 divide-y divide-(--t-borde) rounded-xl border border-(--t-borde) text-sm">
          {encontrados.map((p) => (
            <li key={p.id}>
              <button type="button" onClick={() => elegir(p)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-(--t-capa-2)">
                <span className="min-w-0 break-words">{p.nombre}</span>
                <span className="shrink-0 text-xs text-(--t-tenue)">{p.exacto ? `hay ${textoCantidad(p.stock ?? 0, p.unidad)}` : ""}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : buscando ? (
        <p className="mt-1 text-xs text-(--t-tenue)">No lo encontramos. {ayuda ?? "Si no lo tenés cargado, sumalo en Productos y stock."}</p>
      ) : ayuda ? (
        <p className="mt-1 text-xs text-(--t-tenue)">{ayuda}</p>
      ) : null}
    </div>
  );
}

function Tandas({ tandas }: { tandas: Tanda[] }) {
  const [aviso, setAviso] = useState<Aviso>(null);
  const [guardando, empezar] = useTransition();
  return (
    <section className="caja mt-5 p-4 sm:p-5">
      <h2 className="text-lg font-black">Últimas tandas</h2>
      <Mensaje aviso={aviso} />
      <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
        {tandas.map((t) => (
          <li key={t.id} className="flex items-start justify-between gap-3 py-2">
            <span className={`min-w-0 ${t.deshecha ? "text-(--t-tenue) line-through" : ""}`}>
              <b className="break-words">
                +{textoCantidad(t.cantidad, t.unidad)} {t.nombre}
              </b>
              <span className="block text-xs text-(--t-tenue)">
                {t.fecha}
                {t.costo != null ? ` · costó ${plataExacta(t.costo)}` : ""}
              </span>
            </span>
            {t.deshecha ? (
              <span className="shrink-0 text-xs text-(--t-tenue)">Deshecha</span>
            ) : (
              <button
                type="button"
                disabled={guardando}
                aria-label={`Deshacer la tanda de ${t.nombre} del ${t.fecha}`}
                onClick={() => {
                  if (!confirm(`¿Deshacer la tanda de ${textoCantidad(t.cantidad, t.unidad)} ${t.nombre}? Baja ese stock y vuelven los ingredientes.`)) return;
                  empezar(async () => {
                    const r = await deshacerTanda(t.id);
                    setAviso(r.error ? { ok: false, texto: r.error } : { ok: true, texto: "Tanda deshecha: volvieron los ingredientes." });
                  });
                }}
                className="shrink-0 text-xs underline disabled:opacity-70"
              >
                Deshacer
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
