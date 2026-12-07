"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { coincideExacto, normalizar, palabrasBuscadas } from "@/lib/busqueda";
import { plata } from "@/lib/formato";
import Link from "next/link";
import { enlaceWhatsapp, MEDIOS, nombreMedio } from "@/lib/panel/gestion";
import { anularVenta, registrarVenta, type ItemVenta, type MedioPago } from "@/app/(sitio)/comerciante/acciones";
import { guardarCliente } from "@/app/panel/gestion-acciones";
import { esFaltaDeConexion, idPendiente, sumarPendiente } from "@/lib/panel/ventas-pendientes";
import { calcularVuelto, pagosSugeridos } from "@/lib/panel/vuelto";
import { BotonLector } from "./lector-codigo";
import { VentasPendientes } from "./pendientes";

export type ProductoMostrador = {
  id: number;
  nombre: string;
  precio: number | null;
  stock: number | null;
  exacto: boolean; // con cantidad exacta (los de hay/poco, a consultar o a pedido no bajan stock)
  codigo: string | null;
  grupo: string | null;
  texto: string; // nombre, marca, código… para buscar
  activo: boolean;
  minimo: number | null;
};
export type VentaHoy = {
  id: number;
  numero: number;
  total: number;
  medio: MedioPago;
  hora: string;
  anulada: boolean;
  detalle: string;
  cliente?: string | null;
};
export type ClienteMostrador = { id: number; nombre: string; saldo: number; limite: number | null; telefono?: string | null };
type Ultima = { numero: number; total: number; medio: MedioPago; lineas: { nombre: string; cantidad: number; precio: number }[]; cliente: { nombre: string; telefono?: string | null } | null };

type Linea = { clave: string; producto?: ProductoMostrador; nombre: string; cantidad: number; precio: number };

const MAX_GRILLA = 240; // con más, se pide escribir para no dibujar miles de botones

// Venta de mostrador: todos los productos a la vista para tocar (o buscar, o
// leer el código de barras con la pistola), elegir cómo pagó (o fiarle a un
// cliente) y cobrar. Baja el mismo stock que las reservas de VeciRed.
export function Mostrador({
  comercioId,
  comercioNombre,
  productos,
  ventasHoy,
  clientes,
  puedeAnular = true,
  conFiado = true,
}: {
  comercioId: number;
  comercioNombre: string;
  productos: ProductoMostrador[];
  ventasHoy: VentaHoy[];
  clientes: ClienteMostrador[];
  puedeAnular?: boolean; // los empleados no anulan ventas (el dueño y los encargados, sí)
  conFiado?: boolean;
}) {
  const [busca, setBusca] = useState("");
  const [rubro, setRubro] = useState<string>("");
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [medio, setMedio] = useState<MedioPago>("efectivo");
  // Con cuánto paga (solo efectivo), para calcular el vuelto.
  const [pagaCon, setPagaCon] = useState("");
  const [clienteId, setClienteId] = useState<number | null>(null);
  const [nuevoCliente, setNuevoCliente] = useState(false);
  const [extraClientes, setExtraClientes] = useState<ClienteMostrador[]>([]);
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [cobrando, empezar] = useTransition();
  const [anulando, setAnulando] = useState<VentaHoy | null>(null);
  const [libre, setLibre] = useState<{ nombre: string; precio: string } | null>(null);
  // La última venta cobrada, para mandar o imprimir el comprobante.
  const [ultima, setUltima] = useState<Ultima | null>(null);
  const campo = useRef<HTMLInputElement>(null);
  const zonaCobro = useRef<HTMLDivElement>(null);

  const todosClientes = useMemo(() => [...clientes, ...extraClientes.filter((e) => !clientes.some((c) => c.id === e.id))], [clientes, extraClientes]);
  const cliente = todosClientes.find((c) => c.id === clienteId) ?? null;

  const rubros = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of productos) if (p.grupo) cuenta.set(p.grupo, (cuenta.get(p.grupo) ?? 0) + 1);
    return [...cuenta.entries()].sort((a, b) => a[0].localeCompare(b[0], "es"));
  }, [productos]);

  // Todos los productos (los visibles en la web primero), filtrados por lo que se escribe y el rubro.
  const filtrados = useMemo(() => {
    const palabras = palabrasBuscadas(busca);
    return productos
      .filter((p) => (!rubro || p.grupo === rubro) && (!palabras.length || coincideExacto(p.texto, palabras)))
      .sort((a, b) => Number(b.activo) - Number(a.activo) || a.nombre.localeCompare(b.nombre, "es"));
  }, [busca, rubro, productos]);
  const enGrilla = filtrados.slice(0, MAX_GRILLA);

  const total = lineas.reduce((t, l) => t + l.precio * l.cantidad, 0);
  const vuelto = medio === "efectivo" ? calcularVuelto(total, Number(pagaCon)) : null;
  const unidades = lineas.reduce((t, l) => t + l.cantidad, 0);
  const cantidadDe = (id: number) => lineas.find((l) => l.producto?.id === id)?.cantidad ?? 0;

  function agregar(p: ProductoMostrador, limpiar = false) {
    setAviso(null);
    setLineas((ls) => {
      const ya = ls.find((l) => l.producto?.id === p.id);
      if (ya) return ls.map((l) => (l === ya ? { ...l, cantidad: Math.min(9999, l.cantidad + 1) } : l));
      return [...ls, { clave: `p${p.id}`, producto: p, nombre: p.nombre, cantidad: 1, precio: p.precio ?? 0 }];
    });
    if (limpiar) {
      setBusca("");
      campo.current?.focus();
    }
  }

  // Enter: si es un código de barras exacto (pistola lectora) o hay un solo resultado, se agrega.
  function enter() {
    const t = normalizar(busca).replace(/\s/g, "");
    const porCodigo = t ? productos.find((p) => p.codigo && normalizar(p.codigo).replace(/\s/g, "") === t) : undefined;
    if (porCodigo) return agregar(porCodigo, true);
    if (filtrados.length === 1) return agregar(filtrados[0], true);
  }

  // Con la cámara: suma el producto con ese código (devuelve su nombre para el aviso).
  function porCamara(codigo: string) {
    const t = normalizar(codigo).replace(/s/g, "");
    const p = productos.find((x) => x.codigo && normalizar(x.codigo).replace(/s/g, "") === t);
    if (!p) return null;
    agregar(p);
    return p.nombre;
  }

  const cambiar = (clave: string, cambio: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));
  const sacar = (clave: string) => setLineas((ls) => ls.filter((l) => l.clave !== clave));

  function agregarLibre() {
    if (!libre) return;
    const precio = Number(libre.precio.replace(",", "."));
    if (!Number.isFinite(precio) || precio < 0) return setAviso({ tono: "mal", texto: "Poné un precio válido para el ítem." });
    setLineas((ls) => [...ls, { clave: `l${Date.now()}`, nombre: libre.nombre.trim() || "Varios", cantidad: 1, precio }]);
    setLibre(null);
  }

  const pasaLimite = medio === "fiado" && cliente?.limite != null && cliente.saldo + total > cliente.limite;
  const opcionesPago = [...MEDIOS.map((m) => ({ v: m.v as MedioPago, t: `${m.icono} ${m.t}` })), ...(conFiado ? [{ v: "fiado" as MedioPago, t: "📒 Fiado" }] : [])];


  function cobrar() {
    if (!lineas.length) return;
    if (medio === "fiado" && !cliente) return setAviso({ tono: "mal", texto: "Para fiar, elegí a qué cliente." });
    setAviso(null);
    const items: ItemVenta[] = lineas.map((l) => (l.producto ? { producto: l.producto.id, cantidad: l.cantidad, precio: l.precio } : { nombre: l.nombre, cantidad: l.cantidad, precio: l.precio }));
    // Sin internet (o si se corta al mandarla): queda guardada en este equipo
    // y se registra sola cuando vuelve la conexión.
    const guardarSinConexion = (dudosa: boolean) => {
      sumarPendiente({
        id: idPendiente(),
        comercio: comercioId,
        items,
        medio,
        cliente: clienteId,
        clienteNombre: cliente?.nombre ?? null,
        total,
        creada: new Date().toISOString(),
        dudosa,
      });
      setUltima(null);
      setLineas([]);
      setMedio("efectivo");
      setPagaCon("");
      setClienteId(null);
      setAviso({ tono: "bien", texto: `Sin internet: la venta de ${plata(total)} quedó guardada en este equipo. Se registra sola cuando vuelva la conexión.` });
      campo.current?.focus();
    };
    if (typeof navigator !== "undefined" && !navigator.onLine) return guardarSinConexion(false);
    empezar(async () => {
      let r: Awaited<ReturnType<typeof registrarVenta>>;
      try {
        r = await registrarVenta(comercioId, items, medio, clienteId);
      } catch (e) {
        if (esFaltaDeConexion(e)) return guardarSinConexion(true);
        return setAviso({ tono: "mal", texto: "No pudimos registrar la venta. Probá de nuevo." });
      }
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      // Lo que quedó bajo el mínimo con esta venta (el aviso también le llega al dueño a la campanita).
      const bajos = lineas
        .filter((l) => l.producto?.exacto)
        .filter((l) => {
          const queda = Math.max(0, (l.producto!.stock ?? 0) - l.cantidad);
          return queda <= (l.producto!.minimo ?? 0) && (l.producto!.stock ?? 0) > (l.producto!.minimo ?? 0);
        })
        .map((l) => l.nombre);
      setUltima({
        numero: r.numero ?? 0,
        total: r.total ?? total,
        medio,
        lineas: lineas.map((l) => ({ nombre: l.nombre, cantidad: l.cantidad, precio: l.precio })),
        cliente: cliente ? { nombre: cliente.nombre, telefono: cliente.telefono } : null,
      });
      setLineas([]);
      setMedio("efectivo");
      setPagaCon("");
      setClienteId(null);
      setAviso({
        tono: "bien",
        texto: `Venta N.º ${String(r.numero ?? "").padStart(5, "0")} registrada: ${plata(r.total ?? 0)}${medio === "fiado" && cliente ? `, fiada a ${cliente.nombre}` : ""}.${
          r.faltantes ? ` Ojo: vendiste ${r.faltantes} ${r.faltantes === 1 ? "unidad" : "unidades"} que no figuraban en el stock: revisá el stock de esos productos.` : ""
        }${vuelto ? ` Vuelto: ${plata(vuelto)}.` : ""}${bajos.length ? ` Hay que reponer: ${bajos.join(", ")}.` : ""}`,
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
      setUltima(null);
      setAviso(r.error ? { tono: "mal", texto: r.error } : { tono: "bien", texto: `Venta N.º ${String(v.numero).padStart(5, "0")} anulada. El stock volvió.` });
    });
  }

  const hoyValidas = ventasHoy.filter((v) => !v.anulada);
  const totalHoy = hoyValidas.reduce((t, v) => t + v.total, 0);

  // Atajos de teclado (en la compu): F2 busca, Alt + número elige cómo pagó,
  // F4 o Ctrl + Enter cobra. Se vuelve a enganchar en cada cambio para usar
  // siempre la venta actual.
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        campo.current?.focus();
        campo.current?.select();
        return;
      }
      if (e.key === "F4" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        if (!cobrando) cobrar();
        return;
      }
      if (e.altKey && !e.ctrlKey && /^Digit[1-9]$/.test(e.code)) {
        const m = opcionesPago[Number(e.code.slice(5)) - 1];
        if (m) {
          e.preventDefault();
          setMedio(m.v);
        }
      }
    }
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  });

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_23rem]">
      <VentasPendientes comercioId={comercioId} />
      {/* Productos para elegir */}
      <div className="min-w-0">
        <label className="block text-xs text-(--t-suave)" htmlFor="buscar-mostrador">
          Tocá un producto para sumarlo, buscalo o leé el código de barras
        </label>
        <div className="mt-1 flex gap-2">
        <input
          id="buscar-mostrador"
          ref={campo}
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              enter();
            } else if (e.key === "Escape" && busca) {
              e.preventDefault();
              setBusca("");
            }
          }}
          aria-keyshortcuts="F2"
          autoComplete="off"
          placeholder="Nombre, marca o código…"
          className="campo min-w-0 flex-1 text-base"
        />
        <BotonLector onCodigo={porCamara} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-marino/20 bg-white px-3 text-sm font-semibold text-marino hover:bg-marino/5" />
        </div>
        {rubros.length > 1 ? (
          <div className="sin-barra -mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Rubro">
            {[["", `Todos (${productos.length})`] as const, ...rubros.map(([r, n]) => [r, `${r} (${n})`] as const)].map(([r, t]) => (
              <button
                key={r || "todos"}
                type="button"
                role="radio"
                aria-checked={rubro === r}
                onClick={() => setRubro(r)}
                className={`shrink-0 rounded-full border px-3 py-1 text-xs whitespace-nowrap transition ${rubro === r ? "border-marino bg-marino font-semibold text-white" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
              >
                {t}
              </button>
            ))}
          </div>
        ) : null}

        {productos.length ? (
          <div className="mt-3 max-h-[34rem] overflow-x-hidden overflow-y-auto rounded-2xl border border-(--t-borde) bg-(--t-hundido) p-2 pt-3 xl:max-h-[calc(100vh-17rem)]">
            {enGrilla.length ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2">
                {enGrilla.map((p) => {
                  const lleva = cantidadDe(p.id);
                  const sin = p.exacto && (p.stock ?? 0) <= 0;
                  const bajo = p.exacto && !sin && (p.stock ?? 0) <= (p.minimo ?? 0);
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => agregar(p)}
                        className={`relative flex h-full min-h-[5.5rem] w-full flex-col justify-between rounded-xl border bg-white p-2.5 text-left text-marino shadow-sm transition hover:border-naranja-vivo hover:shadow active:scale-[0.98] ${
                          lleva ? "border-naranja-vivo ring-2 ring-naranja-vivo/40" : "border-marino/10"
                        } ${p.activo ? "" : "opacity-70"}`}
                      >
                        {lleva ? (
                          <span className="absolute -top-2 -right-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-naranja-vivo px-1.5 text-xs font-black text-white shadow">{lleva}</span>
                        ) : null}
                        <span className="line-clamp-2 text-[13px] leading-snug font-semibold">{p.nombre}</span>
                        <span className="mt-1.5 flex flex-wrap items-center justify-between gap-x-1 gap-y-0.5">
                          <span className="text-base leading-tight font-black whitespace-nowrap">{plata(p.precio)}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                              sin ? "bg-[#c92a2a]/12 text-[#c92a2a]" : bajo ? "bg-[#c2410c]/12 text-[#c2410c]" : "bg-marino/5 text-marino/60"
                            }`}
                          >
                            {p.exacto ? (sin ? "Sin stock" : `${bajo ? "Quedan " : ""}${p.stock}`) : "s/cant."}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="px-3 py-6 text-center text-sm text-(--t-suave)">No encontramos ese producto. Podés sumarlo como ítem suelto.</p>
            )}
            {filtrados.length > MAX_GRILLA ? (
              <p className="px-2 pt-2 text-center text-xs text-(--t-suave)">
                Mostrando {MAX_GRILLA} de {filtrados.length}. Escribí o elegí un rubro para encontrar el resto.
              </p>
            ) : null}
          </div>
        ) : (
          <p className="mt-3 rounded-2xl border border-dashed border-(--t-borde) px-3 py-8 text-center text-sm text-(--t-suave)">
            Todavía no cargaste productos. Cargalos en Productos y stock, o vendé con “Ítem suelto”.
          </p>
        )}
      </div>

      {/* Venta actual y cobro */}
      <div ref={zonaCobro} className="scroll-mt-28 space-y-4 xl:sticky xl:top-4 xl:self-start">
        <div className="rounded-2xl border border-(--t-borde)">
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
              <label className="w-24">
                Precio
                <input value={libre.precio} onChange={(e) => setLibre({ ...libre, precio: e.target.value })} inputMode="decimal" placeholder="$" className="campo mt-1 py-1.5" />
              </label>
              <button type="button" onClick={agregarLibre} className="boton rounded-xl px-3 py-2 font-semibold">
                Sumar
              </button>
            </div>
          ) : null}
          {lineas.length ? (
            <ul className="max-h-80 divide-y divide-(--t-borde) overflow-y-auto">
              {lineas.map((l) => {
                const pocos = l.producto?.exacto && (l.producto.stock ?? 0) < l.cantidad;
                return (
                  <li key={l.clave} className="px-3 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 text-sm font-semibold">{l.nombre}</p>
                      <button type="button" onClick={() => sacar(l.clave)} aria-label={`Sacar ${l.nombre}`} className="-mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg text-(--t-tenue) hover:bg-(--t-capa-2) hover:text-(--t-texto)">
                        ✕
                      </button>
                    </div>
                    {pocos ? <p className="text-[11px] text-(--t-acento)">En el sistema quedan {l.producto?.stock ?? 0}: la venta se registra igual.</p> : null}
                    <div className="mt-1 flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <button type="button" aria-label="Uno menos" onClick={() => (l.cantidad > 1 ? cambiar(l.clave, { cantidad: l.cantidad - 1 }) : sacar(l.clave))} className="grid h-8 w-8 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
                          −
                        </button>
                        <input
                          value={l.cantidad}
                          onChange={(e) => cambiar(l.clave, { cantidad: Math.max(1, Math.min(9999, Number(e.target.value.replace(/\D/g, "")) || 1)) })}
                          inputMode="numeric"
                          aria-label={`Cantidad de ${l.nombre}`}
                          className="campo w-12 px-1 py-1 text-center"
                        />
                        <button type="button" aria-label="Uno más" onClick={() => cambiar(l.clave, { cantidad: Math.min(9999, l.cantidad + 1) })} className="grid h-8 w-8 place-items-center rounded-lg bg-(--t-capa-2) text-lg">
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
                          className="campo w-20 px-2 py-1"
                        />
                      </label>
                      <span className="ml-auto text-sm font-bold">{plata(l.precio * l.cantidad)}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="px-3 py-6 text-center text-sm text-(--t-tenue)">Tocá un producto para empezar la venta.</p>
          )}
        </div>

        <div className="rounded-2xl bg-(--t-hundido) p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-(--t-suave)">
              Total{unidades ? ` · ${unidades} ${unidades === 1 ? "unidad" : "unidades"}` : ""}
            </span>
            <span className="text-3xl font-black">{plata(total)}</span>
          </div>
          <p className="mt-3 text-xs text-(--t-suave)">¿Cómo pagó?</p>
          <div role="radiogroup" aria-label="Medio de pago" className="mt-1 grid grid-cols-3 gap-1.5">
            {opcionesPago.map((m, i) => (
              <button
                key={m.v}
                type="button"
                role="radio"
                aria-checked={medio === m.v}
                aria-keyshortcuts={`Alt+${i + 1}`}
                title={`Alt + ${i + 1}`}
                onClick={() => setMedio(m.v)}
                className={`rounded-xl border px-1.5 py-2 text-xs font-semibold transition ${medio === m.v ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
              >
                {m.t}
              </button>
            ))}
          </div>

          {medio === "efectivo" && total > 0 ? (
            <div className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <label htmlFor="paga-con">¿Con cuánto paga?</label>
                <input
                  id="paga-con"
                  value={pagaCon}
                  onChange={(e) => setPagaCon(e.target.value.replace(/\D/g, "").slice(0, 8))}
                  inputMode="numeric"
                  placeholder="$"
                  className="campo w-24 px-2 py-1.5 text-right"
                />
                <button type="button" onClick={() => setPagaCon(String(Math.ceil(total)))} className={`rounded-lg border px-2 py-1.5 font-semibold ${Number(pagaCon) === Math.ceil(total) ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}>
                  Justo
                </button>
                {pagosSugeridos(total).map((m) => (
                  <button key={m} type="button" onClick={() => setPagaCon(String(m))} className={`rounded-lg border px-2 py-1.5 font-semibold ${Number(pagaCon) === m ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}>
                    {plata(m)}
                  </button>
                ))}
              </div>
              {pagaCon ? (
                vuelto != null ? (
                  <p className="mt-2 text-base font-black" role="status">
                    Vuelto: {plata(vuelto)}
                  </p>
                ) : (
                  <p className="mt-2 font-semibold text-[#c92a2a]">Faltan {plata(total - Number(pagaCon))}.</p>
                )
              ) : null}
            </div>
          ) : null}

          {conFiado && (medio === "fiado" || cliente) ? (
            <div className="mt-3 rounded-xl border border-(--t-borde) bg-white/60 p-2.5 text-xs">
              <div className="flex items-end gap-2">
                <label className="min-w-0 flex-1">
                  {medio === "fiado" ? "¿A quién se lo fiás?" : "Cliente (opcional)"}
                  <select value={clienteId ?? ""} onChange={(e) => setClienteId(Number(e.target.value) || null)} className="campo mt-1 py-1.5">
                    <option value="">Elegí un cliente…</option>
                    {todosClientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre}
                        {c.saldo > 0 ? ` · debe ${plata(c.saldo)}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" onClick={() => setNuevoCliente(!nuevoCliente)} className="shrink-0 rounded-lg border border-(--t-borde) px-2.5 py-2 font-semibold hover:bg-(--t-capa-2)">
                  + Nuevo
                </button>
              </div>
              {nuevoCliente ? (
                <ClienteRapido
                  alGuardar={(c) => {
                    setExtraClientes((xs) => [...xs, c]);
                    setClienteId(c.id);
                    setNuevoCliente(false);
                  }}
                />
              ) : null}
              {cliente ? (
                <p className={`mt-2 ${pasaLimite ? "font-semibold text-[#c92a2a]" : "text-(--t-suave)"}`}>
                  {cliente.saldo > 0 ? `Ya debe ${plata(cliente.saldo)}.` : cliente.saldo < 0 ? `Tiene ${plata(-cliente.saldo)} a favor.` : "Está al día."}
                  {medio === "fiado" && total ? ` Con esta venta: ${plata(cliente.saldo + total)}.` : ""}
                  {pasaLimite ? ` Pasa su límite de ${plata(cliente.limite)}.` : ""}
                </p>
              ) : null}
            </div>
          ) : null}

          <button type="button" onClick={cobrar} disabled={!lineas.length || cobrando} aria-keyshortcuts="F4" className="boton mt-4 w-full rounded-xl py-3.5 text-base font-bold">
            {cobrando ? "Registrando…" : !lineas.length ? "Cobrar" : medio === "fiado" ? `Anotar fiado ${plata(total)}` : `Cobrar ${plata(total)}`}
          </button>
          {lineas.length ? (
            <button
              type="button"
              onClick={() => {
                setLineas([]);
                setPagaCon("");
              }}
              className="mt-2 w-full text-xs text-(--t-suave) underline"
            >
              Vaciar la venta
            </button>
          ) : null}
          <p className="mt-2 hidden text-center text-[11px] text-(--t-tenue) lg:pointer-fine:block">
            Atajos: <kbd className="font-semibold">F2</kbd> buscar · <kbd className="font-semibold">Alt + 1…{opcionesPago.length}</kbd> cómo pagó ·{" "}
            <kbd className="font-semibold">F4</kbd> cobrar · <kbd className="font-semibold">Esc</kbd> borrar la búsqueda
          </p>
          {aviso ? (
            <p role={aviso.tono === "mal" ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${aviso.tono === "bien" ? "bg-(--t-bien)/15 text-(--t-bien)" : "bg-(--t-mal)/15 text-(--t-mal)"}`}>
              {aviso.texto}
            </p>
          ) : null}
          {ultima && ultima.numero && aviso?.tono === "bien" ? <Comprobante ultima={ultima} comercio={comercioNombre} /> : null}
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
                    <span className="text-(--t-tenue)">
                      {v.anulada ? "Anulada" : nombreMedio(v.medio)}
                      {v.cliente ? ` · ${v.cliente}` : ""}
                    </span>
                    <span className="flex items-center gap-3">
                      <Link href={`/panel/comprobante/${v.numero}`} className="text-(--t-suave) underline hover:text-(--t-texto)">
                        Comprobante
                      </Link>
                      {v.anulada || !puedeAnular ? null : (
                        <>
                          <Link href={`/panel/comprobante/${v.numero}?devolver=1`} className="text-(--t-suave) underline hover:text-(--t-texto)">
                            Devolver
                          </Link>
                          <button type="button" onClick={() => setAnulando(v)} className="text-(--t-suave) underline hover:text-(--t-texto)">
                            Anular
                          </button>
                        </>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-xs text-(--t-tenue)">Todavía no vendiste nada hoy.</p>
          )}
        </details>
      </div>

      {/* Celular: barra con el total para ir a cobrar sin buscar abajo (y lugar para que no tape lo último) */}
      {lineas.length ? <div aria-hidden className="h-14 xl:hidden" /> : null}
      {lineas.length ? (
        <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-40 border-t border-marino/10 bg-white/95 px-4 py-2.5 [html[data-teclado]_&]:bottom-0 lg:bottom-0 lg:left-64 lg:pb-[calc(0.6rem+env(safe-area-inset-bottom))] text-marino shadow-[0_-6px_20px_rgb(0_0_0/0.12)] backdrop-blur xl:hidden">
          <button type="button" onClick={() => zonaCobro.current?.scrollIntoView({ behavior: "smooth", block: "start" })} className="flex w-full items-center justify-between gap-3">
            <span className="text-sm">
              {unidades} {unidades === 1 ? "unidad" : "unidades"} · <b className="text-lg">{plata(total)}</b>
            </span>
            <span className="boton rounded-xl px-4 py-2 text-sm font-bold">Ver venta y cobrar</span>
          </button>
        </div>
      ) : null}

      {anulando ? (
        <div className="fixed inset-0 z-[90] grid place-items-center bg-black/50 p-4" onClick={() => setAnulando(null)}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="titulo-anular" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl bg-white p-5 text-marino shadow-2xl">
            <p id="titulo-anular" className="text-lg font-bold">
              ¿Anular la venta N.º {String(anulando.numero).padStart(5, "0")}?
            </p>
            <p className="mt-2 text-sm text-marino/80">
              {plata(anulando.total)} · {anulando.detalle}. Los productos vuelven al stock{anulando.medio === "fiado" ? " y se descuenta de la cuenta del cliente" : ""}. La venta queda en el historial como anulada.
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

// Alta rápida de un cliente sin salir del mostrador.
function ClienteRapido({ alGuardar }: { alGuardar: (c: ClienteMostrador) => void }) {
  const [estado, accion, guardando] = useActionState(guardarCliente, {});
  const tel = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (estado.id && estado.nombre) alGuardar({ id: estado.id, nombre: estado.nombre, saldo: 0, limite: null, telefono: tel.current?.value || null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [estado.id]);
  return (
    <form action={accion} className="mt-2 grid grid-cols-[1fr_8rem] gap-2">
      <input name="nombre" required maxLength={80} placeholder="Nombre" aria-label="Nombre del cliente" className="campo py-1.5" />
      <input ref={tel} name="telefono" maxLength={30} inputMode="tel" placeholder="WhatsApp" aria-label="WhatsApp del cliente" className="campo py-1.5" />
      <button disabled={guardando} className="boton col-span-2 rounded-lg py-2 font-semibold">
        {guardando ? "Guardando…" : "Guardar cliente"}
      </button>
      {estado.error ? <p className="col-span-2 text-[#c92a2a]">{estado.error}</p> : null}
    </form>
  );
}

// Después de cobrar: mandar el comprobante por WhatsApp (al cliente, si tiene
// número) o abrirlo para imprimir.
function Comprobante({ ultima, comercio }: { ultima: Ultima; comercio: string }) {
  const n = String(ultima.numero).padStart(5, "0");
  const ahora = new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  const texto =
    `${ultima.cliente ? `¡Hola ${ultima.cliente.nombre.split(" ")[0]}! ` : ""}Te paso el comprobante de tu compra en ${comercio}:\n` +
    `Comprobante N.º ${n} · ${ahora}\n` +
    ultima.lineas.map((l) => `• ${l.cantidad} × ${l.nombre}: ${plata(l.precio * l.cantidad)}`).join("\n") +
    `\nTotal: ${plata(ultima.total)} (${nombreMedio(ultima.medio)})\n¡Gracias!`;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
      <span className="text-(--t-suave)">Comprobante:</span>
      <a
        href={enlaceWhatsapp(ultima.cliente?.telefono, texto)}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-lg bg-[#25d366] px-3 py-1.5 font-semibold text-white hover:bg-[#1ebe5a]"
      >
        {ultima.cliente?.telefono ? `WhatsApp a ${ultima.cliente.nombre.split(" ")[0]}` : "Por WhatsApp"}
      </a>
      <a href={`/panel/comprobante/${ultima.numero}?imprimir=1`} target="_blank" rel="noopener" className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
        Imprimir
      </a>
    </div>
  );
}
