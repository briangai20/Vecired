"use client";

import { useMemo, useState, useTransition } from "react";
import { activarPromo, borrarPromo, guardarPromo, type DatosPromo } from "@/app/panel/gestion-acciones";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { plata, plataExacta } from "@/lib/formato";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { aplicarPromos, DIAS_CORTOS, hoyEnArgentina, resumenPromo, type ModoCantidad, type Promo, type TipoPromo } from "@/lib/panel/promos-mostrador";

type Producto = { id: number; nombre: string; precio: number | null };
type Fila = Promo & { activa: boolean };

const MEDIOS = [...MEDIOS_PARA_ELEGIR.map((m) => ({ v: m.v as string, t: m.t })), { v: "fiado", t: "Cuenta corriente" }];
const NOMBRES_MEDIOS = Object.fromEntries(MEDIOS.map((m) => [m.v, m.t]));
const TIPOS: { v: TipoPromo; t: string; d: string }[] = [
  { v: "cantidad", t: "Por cantidad", d: "2x1, 3x2, la 2da al 50 % o un % menos en un producto" },
  { v: "combo", t: "Combo", d: "Varios productos juntos a un precio" },
  { v: "descuento", t: "Descuento general", d: "Un % menos en toda la compra: por medio de pago, día o desde un monto" },
];

export function Promos({ promos, productos }: { promos: Fila[]; productos: Producto[] }) {
  const nombreDe = useMemo(() => {
    const m = new Map(productos.map((p) => [p.id, p.nombre]));
    return (id: number) => m.get(id) ?? "Producto borrado";
  }, [productos]);
  const { hoy } = hoyEnArgentina();

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] xl:items-start">
      <section className="space-y-3">
        {promos.length ? (
          promos.map((p) => <TarjetaPromo key={p.id} promo={p} productos={productos} nombreDe={nombreDe} hoy={hoy} />)
        ) : (
          <div className="caja p-5 text-sm text-(--t-suave)">
            <p className="font-bold text-(--t-texto)">Todavía no tenés promos.</p>
            <p className="mt-1">Por ejemplo: “2x1 en agujas”, un combo “Hilo + agujas a $1.500” o “10 % menos pagando en efectivo”.</p>
          </div>
        )}
      </section>
      <FormPromo productos={productos} />
    </div>
  );
}

function TarjetaPromo({ promo, productos, nombreDe, hoy }: { promo: Fila; productos: Producto[]; nombreDe: (id: number) => string; hoy: string }) {
  const [editando, setEditando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [haciendo, empezar] = useTransition();
  const vencida = !!promo.hasta && promo.hasta < hoy;
  const estado = !promo.activa ? "Pausada" : vencida ? "Terminó" : "Activa";

  const hacer = (accion: () => Promise<{ error?: string }>) =>
    empezar(async () => {
      setError(null);
      const r = await accion();
      if (r.error) setError(r.error);
    });

  return (
    <article className={`caja p-4 ${estado === "Activa" ? "" : "opacity-80"}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-black break-words">{promo.nombre}</h2>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${estado === "Activa" ? "bg-[#1d7a4f]/12 text-[#1d7a4f]" : "bg-(--t-capa) text-(--t-suave)"}`}
            >
              {estado}
            </span>
          </div>
          <p className="text-sm text-(--t-suave)">{resumenPromo(promo, nombreDe, NOMBRES_MEDIOS)}</p>
          {promo.hasta ? <p className="text-xs text-(--t-tenue)">Hasta el {promo.hasta.split("-").reverse().join("/")}</p> : null}
        </div>
        {editando ? null : (
          <div className="flex flex-wrap gap-1.5">
            <button type="button" disabled={haciendo} onClick={() => hacer(() => activarPromo(promo.id, !promo.activa))} className="rounded-lg border border-(--t-borde) px-3 py-1 text-sm font-semibold hover:bg-(--t-capa-2)">
              {promo.activa ? "Pausar" : "Activar"}
            </button>
            <button type="button" onClick={() => setEditando(true)} className="rounded-lg border border-(--t-borde) px-3 py-1 text-sm font-semibold hover:bg-(--t-capa-2)">
              Editar
            </button>
            {borrando ? null : (
              <button type="button" onClick={() => setBorrando(true)} className="rounded-xl px-3 py-1.5 text-sm font-semibold text-[#b42318]">
                Borrar
              </button>
            )}
          </div>
        )}
      </div>
      {borrando ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-[#b42318]/8 px-3 py-2 text-sm">
          <span>¿Borrar “{promo.nombre}”? Las ventas que ya la usaron no cambian.</span>
          <button type="button" disabled={haciendo} onClick={() => hacer(() => borrarPromo(promo.id))} className="rounded-lg bg-[#b42318] px-3 py-1 font-semibold text-white">
            Sí, borrar
          </button>
          <button type="button" onClick={() => setBorrando(false)} className="rounded-lg px-3 py-1 font-semibold">
            No
          </button>
        </div>
      ) : null}
      {editando ? <FormPromo promo={promo} productos={productos} alTerminar={() => setEditando(false)} /> : null}
      {error ? <p className="mt-2 text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
    </article>
  );
}

// Buscar un producto por nombre para sumarlo a la promo.
function ElegirProducto({ productos, alElegir, etiqueta }: { productos: Producto[]; alElegir: (p: Producto) => void; etiqueta: string }) {
  const [texto, setTexto] = useState("");
  const buscando = !!normalizar(texto);
  const hallado = buscarCorrigiendo(productos, (p) => p.nombre, texto);
  const encontrados = buscando ? hallado.lista.slice(0, 8) : [];
  return (
    <div className="text-xs">
      <label className="block">
        {etiqueta}
        <ConVoz className="mt-1">
          <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscá por nombre…" className="campo pr-12" />
        </ConVoz>
      </label>
      {hallado.aprox ? <AvisoCorreccion q={texto} corregida={hallado.corregida} alCorregir={setTexto} className="mt-1" /> : null}
      {encontrados.length ? (
        <ul className="mt-1 divide-y divide-(--t-borde) overflow-hidden rounded-xl border border-(--t-borde)">
          {encontrados.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => {
                  alElegir(p);
                  setTexto("");
                }}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-(--t-capa)"
              >
                <span className="min-w-0 break-words">{p.nombre}</span>
                <span className="shrink-0 text-(--t-suave)">{p.precio == null ? "Sin precio" : plata(p.precio)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : buscando ? (
        <p className="mt-1 text-(--t-tenue)">No hay productos con ese nombre.</p>
      ) : null}
    </div>
  );
}

const vacio = (s: string) => s.replace(/[^\d]/g, "").slice(0, 3);

function FormPromo({ promo, productos, alTerminar }: { promo?: Fila; productos: Producto[]; alTerminar?: () => void }) {
  const [nombre, setNombre] = useState(promo?.nombre ?? "");
  const [tipo, setTipo] = useState<TipoPromo>(promo?.tipo ?? "cantidad");
  const [producto, setProducto] = useState<number | null>(promo?.producto ?? null);
  const [modo, setModo] = useState<ModoCantidad>(promo?.modo ?? "nxm");
  const [lleva, setLleva] = useState(String(promo?.lleva ?? 2));
  const [paga, setPaga] = useState(String(promo?.paga ?? 1));
  const [porcentaje, setPorcentaje] = useState(promo?.porcentaje ? String(promo.porcentaje) : "");
  const [items, setItems] = useState<{ producto: number; cantidad: number }[]>(promo?.items ?? []);
  const [precio, setPrecio] = useState(promo?.precio != null ? String(promo.precio).replace(".", ",") : "");
  const [medios, setMedios] = useState<string[]>(promo?.medios ?? []);
  const [dias, setDias] = useState<number[]>(promo?.dias ?? []);
  const [minimo, setMinimo] = useState(promo?.minimo ? String(promo.minimo).replace(".", ",") : "");
  const [hasta, setHasta] = useState(promo?.hasta ?? "");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardando, empezar] = useTransition();
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const num = (s: string) => Number(s.replace(/\./g, "").replace(",", ".")) || 0;

  const datos: DatosPromo = {
    nombre,
    tipo,
    producto,
    modo: tipo === "cantidad" ? modo : null,
    lleva: Number(lleva) || null,
    paga: Number(paga) || null,
    porcentaje: Number(porcentaje) || null,
    precio: tipo === "combo" ? num(precio) : null,
    items,
    medios,
    dias,
    minimo: num(minimo),
    hasta: hasta || null,
  };

  // Un ejemplo con números reales, con la misma cuenta que el mostrador.
  const ejemplo = (() => {
    const promoEjemplo: Promo = { ...datos, id: 1, dias: [], hasta: null, medios: [], minimo: 0, items };
    const dia = { medio: "efectivo", dia: 0, hoy: "2000-01-01" };
    if (tipo === "cantidad") {
      const p = producto ? porId.get(producto) : null;
      if (!p?.precio) return null;
      const cantidad = modo === "nxm" ? Number(lleva) || 2 : 2;
      const r = aplicarPromos([{ producto: p.id, cantidad, precio: p.precio }], [promoEjemplo], dia);
      if (!r.descuento) return null;
      return `Llevando ${cantidad}: ${plata(cantidad * p.precio)} → ${plataExacta(cantidad * p.precio - r.descuento)} (ahorra ${plataExacta(r.descuento)}).`;
    }
    if (tipo === "combo") {
      const separado = items.reduce((t, it) => t + it.cantidad * (porId.get(it.producto)?.precio ?? 0), 0);
      if (!items.length || !precio) return null;
      const ahorro = separado - num(precio);
      return ahorro > 0
        ? `Por separado ${plata(separado)} → combo ${plataExacta(num(precio))} (ahorra ${plataExacta(ahorro)}).`
        : `Ojo: por separado sale ${plata(separado)}, el combo tiene que salir menos.`;
    }
    if (!porcentaje) return null;
    const total = Math.max(num(minimo), 10000);
    const r = aplicarPromos([{ producto: 1, cantidad: 1, precio: total }], [{ ...promoEjemplo, tipo: "descuento" }], dia);
    return `Una compra de ${plata(total)} queda en ${plataExacta(total - r.descuento)}.`;
  })();

  function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setAviso(null);
    empezar(async () => {
      const r = await guardarPromo(datos, promo?.id);
      if (r.error) return setError(r.error);
      if (!promo) {
        setNombre("");
        setProducto(null);
        setItems([]);
        setPrecio("");
        setPorcentaje("");
        setMinimo("");
        setHasta("");
        setMedios([]);
        setDias([]);
        setAviso("Listo: la promo ya se aplica en el mostrador.");
      }
      alTerminar?.();
    });
  }

  const alternar = <T,>(lista: T[], v: T) => (lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);
  const chip = (activo: boolean) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold ${activo ? "border-(--t-acento) bg-(--t-acento) text-white" : "border-(--t-borde) text-(--t-suave)"}`;

  return (
    <form onSubmit={guardar} className={promo ? "mt-3 space-y-3 border-t border-(--t-borde) pt-3" : "caja space-y-3 p-4 sm:p-5"}>
      {promo ? null : <h2 className="text-lg font-black">Nueva promo</h2>}
      {promo ? null : (
        <fieldset className="grid gap-1.5">
          <legend className="mb-1 text-xs">Tipo de promo</legend>
          {TIPOS.map((t) => (
            <label key={t.v} className={`flex cursor-pointer gap-2 rounded-xl border p-2.5 text-sm ${tipo === t.v ? "border-(--t-acento) bg-(--t-capa)" : "border-(--t-borde)"}`}>
              <input type="radio" name="tipo" checked={tipo === t.v} onChange={() => setTipo(t.v)} className="mt-1" />
              <span>
                <b className="block">{t.t}</b>
                <span className="text-xs text-(--t-suave)">{t.d}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}
      <label className="block text-xs">
        Nombre (así aparece en el mostrador y en el comprobante)
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={60}
          required
          placeholder={tipo === "cantidad" ? "Ej.: 2x1 en agujas" : tipo === "combo" ? "Ej.: Combo costura" : "Ej.: 10 % en efectivo"}
          className="campo mt-1"
        />
      </label>

      {tipo === "cantidad" ? (
        <>
          {producto ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
              <span className="min-w-0 break-words">
                <span className="block text-xs text-(--t-suave)">Producto</span>
                <b>{porId.get(producto)?.nombre ?? "Producto borrado"}</b>
              </span>
              <button type="button" onClick={() => setProducto(null)} className="shrink-0 text-xs font-semibold text-(--t-suave) underline">
                Cambiar
              </button>
            </div>
          ) : (
            <ElegirProducto productos={productos} etiqueta="Producto" alElegir={(p) => setProducto(p.id)} />
          )}
          <label className="block text-xs">
            Qué promo
            <select value={modo} onChange={(e) => setModo(e.target.value as ModoCantidad)} className="campo mt-1">
              <option value="nxm">Llevá y pagá menos (2x1, 3x2…)</option>
              <option value="segunda">Descuento en la 2da unidad</option>
              <option value="porcentaje">Un % menos en cada unidad</option>
            </select>
          </label>
          {modo === "nxm" ? (
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs">
                Lleva
                <input value={lleva} onChange={(e) => setLleva(vacio(e.target.value))} inputMode="numeric" className="campo mt-1" />
              </label>
              <label className="block text-xs">
                Paga
                <input value={paga} onChange={(e) => setPaga(vacio(e.target.value))} inputMode="numeric" className="campo mt-1" />
              </label>
            </div>
          ) : (
            <label className="block text-xs">
              {modo === "segunda" ? "Descuento en la 2da unidad (100 % = gratis)" : "Descuento"}
              <span className="relative mt-1 block">
                <input value={porcentaje} onChange={(e) => setPorcentaje(vacio(e.target.value))} inputMode="numeric" placeholder={modo === "segunda" ? "50" : "20"} className="campo pr-7" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-(--t-tenue)">%</span>
              </span>
            </label>
          )}
        </>
      ) : null}

      {tipo === "combo" ? (
        <>
          {items.length ? (
            <ul className="space-y-1.5">
              {items.map((it) => (
                <li key={it.producto} className="flex items-center gap-2 rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
                  <input
                    value={it.cantidad}
                    onChange={(e) => setItems(items.map((x) => (x.producto === it.producto ? { ...x, cantidad: Math.min(99, Number(vacio(e.target.value)) || 1) } : x)))}
                    inputMode="numeric"
                    aria-label={`Cantidad de ${porId.get(it.producto)?.nombre ?? "producto"}`}
                    className="campo w-14 shrink-0 text-center"
                  />
                  <span className="min-w-0 flex-1 break-words">× {porId.get(it.producto)?.nombre ?? "Producto borrado"}</span>
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((x) => x.producto !== it.producto))}
                    aria-label={`Sacar ${porId.get(it.producto)?.nombre ?? "producto"}`}
                    className="shrink-0 px-1 text-lg leading-none text-(--t-suave)"
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <ElegirProducto
            productos={productos}
            etiqueta={items.length ? "Sumar otro producto" : "Productos del combo"}
            alElegir={(p) =>
              setItems(items.some((x) => x.producto === p.id) ? items.map((x) => (x.producto === p.id ? { ...x, cantidad: Math.min(99, x.cantidad + 1) } : x)) : [...items, { producto: p.id, cantidad: 1 }])
            }
          />
          <label className="block text-xs">
            Precio del combo entero
            <span className="relative mt-1 block">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-(--t-tenue)">$</span>
              <input value={precio} onChange={(e) => setPrecio(e.target.value.replace(/[^\d,.]/g, "").slice(0, 12))} inputMode="decimal" className="campo pl-7" />
            </span>
          </label>
        </>
      ) : null}

      {tipo === "descuento" ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-xs">
              Descuento
              <span className="relative mt-1 block">
                <input value={porcentaje} onChange={(e) => setPorcentaje(vacio(e.target.value))} inputMode="numeric" placeholder="10" className="campo pr-7" />
                <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-(--t-tenue)">%</span>
              </span>
            </label>
            <label className="block text-xs">
              Desde (opcional)
              <span className="relative mt-1 block">
                <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-(--t-tenue)">$</span>
                <input value={minimo} onChange={(e) => setMinimo(e.target.value.replace(/[^\d,.]/g, "").slice(0, 12))} inputMode="decimal" placeholder="0" className="campo pl-7" />
              </span>
            </label>
          </div>
          <fieldset>
            <legend className="mb-1 text-xs">Pagando con (si no marcás ninguno, vale para todos)</legend>
            <div className="flex flex-wrap gap-1.5">
              {MEDIOS.map((m) => (
                <button key={m.v} type="button" aria-pressed={medios.includes(m.v)} onClick={() => setMedios(alternar(medios, m.v))} className={chip(medios.includes(m.v))}>
                  {m.t}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      ) : null}

      <fieldset>
        <legend className="mb-1 text-xs">Qué días (si no marcás ninguno, todos los días)</legend>
        <div className="flex flex-wrap gap-1.5">
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <button key={d} type="button" aria-pressed={dias.includes(d)} onClick={() => setDias(alternar(dias, d))} className={chip(dias.includes(d))}>
              {DIAS_CORTOS[d]}
            </button>
          ))}
        </div>
      </fieldset>
      <label className="block text-xs">
        Hasta (opcional)
        <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} className="campo mt-1" />
      </label>

      {ejemplo ? <p className="rounded-xl bg-(--t-capa) px-3 py-2 text-xs text-(--t-suave)">Ejemplo: {ejemplo}</p> : null}

      <div className="flex flex-wrap items-center gap-2">
        <button disabled={guardando} className="boton rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-70">
          {guardando ? "Guardando…" : promo ? "Guardar" : "Crear la promo"}
        </button>
        {promo ? (
          <button type="button" onClick={alTerminar} className="rounded-xl px-3 py-2 text-sm font-semibold text-(--t-suave)">
            Volver
          </button>
        ) : null}
      </div>
      {error ? <p className="text-sm font-semibold text-[#b42318]">✖ {error}</p> : null}
      {aviso ? <p className="text-sm font-semibold text-[#1d7a4f]">✔ {aviso}</p> : null}
    </form>
  );
}
