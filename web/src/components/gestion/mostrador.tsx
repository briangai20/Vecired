"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { coincideExacto, normalizar, palabrasBuscadas } from "@/lib/busqueda";
import { plata } from "@/lib/formato";
import { anularVenta, registrarVenta, type ItemVenta, type MedioPago } from "@/app/(sitio)/comerciante/acciones";

export type ProductoMostrador = {
  id: number;
  nombre: string;
  precio: number | null;
  stock: number | null;
  exacto: boolean; // con cantidad exacta (los de hay/poco, a consultar o a pedido no bajan stock)
  codigo: string | null;
  texto: string; // nombre, marca, código… para buscar
  activo: boolean;
};
export type VentaHoy = {
  id: number;
  numero: number;
  total: number;
  medio: MedioPago;
  hora: string;
  anulada: boolean;
  detalle: string;
};

const MEDIOS: { v: MedioPago; t: string }[] = [
  { v: "efectivo", t: "💵 Efectivo" },
  { v: "transferencia", t: "🏦 Transferencia" },
  { v: "debito", t: "💳 Débito" },
  { v: "credito", t: "💳 Crédito" },
  { v: "qr", t: "📱 QR" },
  { v: "otro", t: "Otro" },
];
const nombreMedio = (m: MedioPago) => MEDIOS.find((x) => x.v === m)?.t.replace(/^\S+\s/, "") ?? m;

type Linea = { clave: string; producto?: ProductoMostrador; nombre: string; cantidad: number; precio: number };

// Venta de mostrador: buscar (o leer el código de barras con la pistola),
// sumar a la venta, elegir cómo pagó y cobrar. Baja el mismo stock que las
// reservas de VeciRed, así la web siempre muestra lo que hay.
export function Mostrador({
  comercioId,
  productos,
  ventasHoy,
  puedeAnular = true,
}: {
  comercioId: number;
  productos: ProductoMostrador[];
  ventasHoy: VentaHoy[];
  puedeAnular?: boolean; // los empleados no anulan ventas (el dueño y los encargados, sí)
}) {
  const [busca, setBusca] = useState("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [medio, setMedio] = useState<MedioPago>("efectivo");
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [cobrando, empezar] = useTransition();
  const [anulando, setAnulando] = useState<VentaHoy | null>(null);
  const [libre, setLibre] = useState<{ nombre: string; precio: string } | null>(null);
  const campo = useRef<HTMLInputElement>(null);

  const visibles = useMemo(() => {
    const palabras = palabrasBuscadas(busca);
    if (!palabras.length) return [];
    return productos.filter((p) => coincideExacto(p.texto, palabras)).slice(0, 12);
  }, [busca, productos]);

  const total = lineas.reduce((t, l) => t + l.precio * l.cantidad, 0);
  const unidades = lineas.reduce((t, l) => t + l.cantidad, 0);

  function agregar(p: ProductoMostrador) {
    setAviso(null);
    setLineas((ls) => {
      const ya = ls.find((l) => l.producto?.id === p.id);
      if (ya) return ls.map((l) => (l === ya ? { ...l, cantidad: Math.min(9999, l.cantidad + 1) } : l));
      return [...ls, { clave: `p${p.id}`, producto: p, nombre: p.nombre, cantidad: 1, precio: p.precio ?? 0 }];
    });
    setBusca("");
    campo.current?.focus();
  }

  // Enter: si es un código de barras exacto (pistola lectora) o hay un solo resultado, se agrega.
  function enter() {
    const t = normalizar(busca).replace(/\s/g, "");
    const porCodigo = t ? productos.find((p) => p.codigo && normalizar(p.codigo).replace(/\s/g, "") === t) : undefined;
    if (porCodigo) return agregar(porCodigo);
    if (visibles.length === 1) return agregar(visibles[0]);
  }

  const cambiar = (clave: string, cambio: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  const sacar = (clave: string) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  function agregarLibre() {
    if (!libre) return;
    const precio = Number(libre.precio.replace(",", "."));
    if (!Number.isFinite(precio) || precio < 0) return setAviso({ tono: "mal", texto: "Poné un precio válido para el ítem." });
    setLineas((ls) => [...ls, { clave: `l${Date.now()}`, nombre: libre.nombre.trim() || "Varios", cantidad: 1, precio }]);
    setLibre(null);
    campo.current?.focus();
  }

  function cobrar() {
    if (!lineas.length) return;
    setAviso(null);
    const items: ItemVenta[] = lineas.map((l) => (l.producto ? { producto: l.producto.id, cantidad: l.cantidad, precio: l.precio } : { nombre: l.nombre, cantidad: l.cantidad, precio: l.precio }));
    empezar(async () => {
      const r = await registrarVenta(comercioId, items, medio);
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      setLineas([]);
      setMedio("efectivo");
      setAviso({
        tono: "bien",
        texto: `Venta N.º ${String(r.numero ?? "").padStart(5, "0")} registrada: ${plata(r.total ?? 0)}.${
          r.faltantes ? ` Ojo: vendiste ${r.faltantes} ${r.faltantes === 1 ? "unidad" : "unidades"} que no figuraban en el stock: revisá el stock de esos productos.` : ""
        }`,
      });
      campo.current?.focus();
    });
  }

  function confirmarAnular() {
    if (!anulando) return;
    const v = anulando;
    empezar(async () => {
      const r = await anularVenta(v.id);
      setAnulando(null);
      setAviso(r.error ? { tono: "mal", texto: r.error } : { tono: "bien", texto: `Venta N.º ${String(v.numero).padStart(5, "0")} anulada. El stock volvió.` });
    });
  }

  const hoyValidas = ventasHoy.filter((v) => !v.anulada);
  const totalHoy = hoyValidas.reduce((t, v) => t + v.total, 0);

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_22rem]">
      {/* Buscar y venta actual */}
      <div className="min-w-0">
        <label className="block text-xs text-(--t-suave)" htmlFor="buscar-mostrador">
          Buscá el producto o leé el código de barras
        </label>
        <div className="relative mt-1">
          <input
            id="buscar-mostrador"
            ref={campo}
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                enter();
              }
            }}
            autoComplete="off"
            autoFocus
            placeholder="Nombre, marca o código…"
            className="campo text-base"
          />
          {visibles.length ? (
            <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-xl border border-marino/15 bg-white py-1 text-sm text-marino shadow-xl">
              {visibles.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => agregar(p)}
                    className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-naranja/10 active:bg-naranja/20"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.nombre}</span>
                      <span className="block text-xs text-marino/65">
                        {p.exacto ? (p.stock ? `Quedan ${p.stock}` : "Sin stock cargado") : "Stock sin cantidad exacta"}
                        {p.codigo ? ` · ${p.codigo}` : ""}
                        {p.activo ? "" : " · Oculto en la web"}
                      </span>
                    </span>
                    <span className="shrink-0 font-bold">{plata(p.precio)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : busca.trim() ? (
            <p className="mt-2 text-xs text-(--t-suave)">No encontramos ese producto. Podés sumarlo como ítem suelto.</p>
          ) : null}
        </div>

        <div className="mt-4 rounded-2xl border border-(--t-borde)">
          <div className="flex items-center justify-between gap-2 border-b border-(--t-borde) px-3 py-2">
            <p className="text-sm font-semibold">🧾 Venta actual</p>
            <button type="button" onClick={() => setLibre(libre ? null : { nombre: "", precio: "" })} className="text-xs underline">
              + Ítem suelto
            </button>
          </div>
          {libre ? (
            <div className="flex flex-wrap items-end gap-2 border-b border-(--t-borde) px-3 py-2 text-xs">
              <label className="min-w-0 flex-1">
                Qué es
                <input value={libre.nombre} onChange={(e) => setLibre({ ...libre, nombre: e.target.value })} placeholder="Varios" className="campo mt-1 py-1.5" />
              </label>
              <label className="w-28">
                Precio
                <input value={libre.precio} onChange={(e) => setLibre({ ...libre, precio: e.target.value })} inputMode="decimal" placeholder="$" className="campo mt-1 py-1.5" />
              </label>
              <button type="button" onClick={agregarLibre} className="boton rounded-xl px-3 py-2 font-semibold">
                Sumar
              </button>
            </div>
          ) : null}
          {lineas.length ? (
            <ul className="divide-y divide-(--t-borde)">
              {lineas.map((l) => {
                const pocos = l.producto?.exacto && (l.producto.stock ?? 0) < l.cantidad;
                return (
                  <li key={l.clave} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
                    <div className="min-w-0 flex-1 basis-40">
                      <p className="truncate text-sm font-semibold">{l.nombre}</p>
                      {pocos ? <p className="text-[11px] text-(--t-acento)">En el sistema quedan {l.producto?.stock ?? 0}: la venta se registra igual.</p> : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="Uno menos" onClick={() => (l.cantidad > 1 ? cambiar(l.clave, { cantidad: l.cantidad - 1 }) : sacar(l.clave))} className="grid h-9 w-9 place-items-center rounded-lg bg-(--t-capa-2) text-lg hover:bg-(--t-capa-2)">
                        −
                      </button>
                      <input
                        value={l.cantidad}
                        onChange={(e) => cambiar(l.clave, { cantidad: Math.max(1, Math.min(9999, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
                        inputMode="numeric"
                        aria-label={`Cantidad de ${l.nombre}`}
                        className="campo w-14 px-1 py-1.5 text-center"
                      />
                      <button type="button" aria-label="Uno más" onClick={() => cambiar(l.clave, { cantidad: Math.min(9999, l.cantidad + 1) })} className="grid h-9 w-9 place-items-center rounded-lg bg-(--t-capa-2) text-lg hover:bg-(--t-capa-2)">
                        +
                      </button>
                    </div>
                    <label className="flex items-center gap-1 text-xs text-(--t-suave)">
                      $
                      <input
                        value={l.precio}
                        onChange={(e) => cambiar(l.clave, { precio: Math.max(0, Number(e.target.value.replace(",", ".")) || 0) })}
                        inputMode="decimal"
                        aria-label={`Precio de ${l.nombre}`}
                        className="campo w-24 px-2 py-1.5"
                      />
                    </label>
                    <span className="w-24 text-right text-sm font-bold">{plata(l.precio * l.cantidad)}</span>
                    <button type="button" onClick={() => sacar(l.clave)} aria-label={`Sacar ${l.nombre}`} className="grid h-9 w-9 place-items-center rounded-lg text-(--t-tenue) hover:bg-(--t-capa-2) hover:text-(--t-texto)">
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 py-6 text-center text-sm text-(--t-tenue)">Buscá un producto arriba para empezar la venta.</p>
          )}
        </div>
      </div>

      {/* Cobrar y ventas del día */}
      <div className="space-y-4">
        <div className="rounded-2xl bg-(--t-hundido) p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-(--t-suave)">
              Total{unidades ? ` · ${unidades} ${unidades === 1 ? "unidad" : "unidades"}` : ""}
            </span>
            <span className="text-3xl font-black">{plata(total)}</span>
          </div>
          <p className="mt-3 text-xs text-(--t-suave)">¿Cómo pagó?</p>
          <div role="radiogroup" aria-label="Medio de pago" className="mt-1 grid grid-cols-2 gap-1.5">
            {MEDIOS.map((m) => (
              <button
                key={m.v}
                type="button"
                role="radio"
                aria-checked={medio === m.v}
                onClick={() => setMedio(m.v)}
                className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${medio === m.v ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
              >
                {m.t}
              </button>
            ))}
          </div>
          <button type="button" onClick={cobrar} disabled={!lineas.length || cobrando} className="boton mt-4 w-full rounded-xl py-3.5 text-base font-bold">
            {cobrando ? "Registrando…" : lineas.length ? `Cobrar ${plata(total)}` : "Cobrar"}
          </button>
          {lineas.length ? (
            <button type="button" onClick={() => setLineas([])} className="mt-2 w-full text-xs text-(--t-suave) underline">
              Vaciar la venta
            </button>
          ) : null}
          {aviso ? (
            <p role={aviso.tono === "mal" ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${aviso.tono === "bien" ? "bg-(--t-bien)/15 text-(--t-bien)" : "bg-(--t-mal)/15 text-(--t-mal)"}`}>
              {aviso.texto}
            </p>
          ) : null}
        </div>

        <details className="rounded-2xl border border-(--t-borde) p-3" open={ventasHoy.length > 0}>
          <summary className="cursor-pointer text-sm font-semibold">
            Ventas de hoy · {plata(totalHoy)} <span className="font-normal text-(--t-suave)">({hoyValidas.length})</span>
          </summary>
          {ventasHoy.length ? (
            <ul className="mt-2 max-h-80 divide-y divide-(--t-borde) overflow-y-auto">
              {ventasHoy.map((v) => (
                <li key={v.id} className={`py-2 text-xs ${v.anulada ? "opacity-60" : ""}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="font-semibold">
                      N.º {String(v.numero).padStart(5, "0")} · {v.hora}
                    </span>
                    <span className={`font-bold ${v.anulada ? "line-through" : ""}`}>{plata(v.total)}</span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-(--t-suave)">{v.detalle}</p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-(--t-tenue)">{v.anulada ? "Anulada" : nombreMedio(v.medio)}</span>
                    {v.anulada || !puedeAnular ? null : (
                      <button type="button" onClick={() => setAnulando(v)} className="text-(--t-suave) underline hover:text-(--t-texto)">
                        Anular
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-(--t-tenue)">Todavía no vendiste nada hoy.</p>
          )}
        </details>
      </div>

      {anulando ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-4" onClick={() => setAnulando(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="titulo-anular" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-5 text-marino shadow-2xl">
            <p id="titulo-anular" className="text-lg font-bold">
              ¿Anular la venta N.º {String(anulando.numero).padStart(5, "0")}?
            </p>
            <p className="mt-2 text-sm text-marino/80">
              {plata(anulando.total)} · {anulando.detalle}. Los productos vuelven al stock. La venta queda en el historial como anulada.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setAnulando(null)} className="rounded-xl border border-marino/25 px-4 py-2 text-sm font-medium hover:bg-marino/5">
                No
              </button>
              <button type="button" onClick={confirmarAnular} disabled={cobrando} className="rounded-xl bg-[#c92a2a] px-4 py-2 text-sm font-semibold text-white hover:bg-[#a61e1e]">
                {cobrando ? "Anulando…" : "Sí, anular"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
