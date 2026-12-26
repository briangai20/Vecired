"use client";

import { useMemo, useState, useTransition } from "react";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";
import { plata } from "@/lib/formato";
import { BotonLector } from "@/components/gestion/lector-codigo";
import { FACTURA_VACIA, type DatosFactura } from "@/lib/panel/factura";
import { registrarCompra } from "../gestion-acciones";
import { useConCodigo } from "@/components/panel/codigo";
import { CamposFactura } from "./campos-factura";
import { porUnidad, redondear3, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";
import { CampoCantidad } from "@/components/gestion/campo-cantidad";

type Producto = { id: number; nombre: string; codigo: string | null; unidad: string; stock: number | null; exacto: boolean; proveedor: number | null; ultimoCosto: number | null };
type Linea = { producto: Producto; cantidad: number; costo: number; vence: string };

// Cargar lo que trajo el proveedor: el stock sube solo (también en la web).
export function NuevaCompra({ productos, proveedores, inicial, pedido = [], conVencimiento }: { conVencimiento: boolean; productos: Producto[]; proveedores: { id: number; nombre: string }[]; inicial?: number | null; pedido?: { id: number; cantidad: number }[] }) {
  const [proveedor, setProveedor] = useState<number | null>(inicial ?? (pedido.length ? null : (proveedores[0]?.id ?? null)));
  const [remito, setRemito] = useState("");
  const [factura, setFactura] = useState<DatosFactura>(FACTURA_VACIA);
  const [busca, setBusca] = useState("");
  // Si viene de un pedido, arranca con lo que se pidió (se corrige si trajo otra cosa).
  const [lineas, setLineas] = useState<Linea[]>(() =>
    pedido.flatMap(({ id, cantidad }) => {
      const p = productos.find((x) => x.id === id);
      return p ? [{ producto: p, cantidad, costo: p.ultimoCosto ?? 0, vence: "" }] : [];
    }),
  );
  const [aviso, setAviso] = useState<{ tono: "bien" | "mal"; texto: string } | null>(null);
  const [guardando, empezar] = useTransition();
  const conCodigo = useConCodigo();

  const { lista: sugeridos, ...hallado } = useMemo(() => {
    const nada = { aprox: false, corregida: null };
    if (!normalizar(busca)) return { ...nada, lista: [] };
    const t = normalizar(busca).replace(/\s/g, "");
    const exacto = productos.filter((p) => p.codigo && normalizar(p.codigo).replace(/\s/g, "") === t);
    if (exacto.length) return { ...nada, lista: exacto };
    // Primero los de este proveedor.
    const orden = [...productos].sort((a, b) => Number(b.proveedor === proveedor) - Number(a.proveedor === proveedor));
    const r = buscarCorrigiendo(orden, (p) => `${p.nombre} ${p.codigo ?? ""}`, busca);
    return { ...r, lista: r.lista.slice(0, 10) };
  }, [busca, productos, proveedor]);

  // Los productos de este proveedor, para sumarlos de un toque.
  const delProveedor = productos.filter((p) => proveedor && p.proveedor === proveedor && !lineas.some((l) => l.producto.id === p.id)).slice(0, 30);

  function sumar(p: Producto) {
    setAviso(null);
    setLineas((ls) => (ls.some((l) => l.producto.id === p.id) ? ls.map((l) => (l.producto.id === p.id ? { ...l, cantidad: redondear3(l.cantidad + 1) } : l)) : [...ls, { producto: p, cantidad: 1, costo: p.ultimoCosto ?? 0, vence: "" }]));
    setBusca("");
  }
  // Con la cámara: suma una unidad del producto con ese código.
  function porCamara(codigo: string) {
    const t = normalizar(codigo).replace(/\s/g, "");
    const p = productos.find((x) => x.codigo && normalizar(x.codigo).replace(/\s/g, "") === t);
    if (!p) return null;
    sumar(p);
    return p.nombre;
  }
  const cambiar = (id: number, c: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.producto.id === id ? { ...l, ...c } : l)));
  const total = lineas.reduce((t, l) => t + l.cantidad * l.costo, 0);

  function guardar() {
    empezar(async () => {
      // Si el comercio pide código para algo de la compra, se abre el cuadro para ponerlo.
      const r = await conCodigo(() =>
        registrarCompra(
          proveedor,
          remito,
          lineas.map((l) => ({ producto: l.producto.id, cantidad: l.cantidad, unidad: l.producto.unidad, costo: l.costo, vence: l.vence || null })),
          factura,
        ),
      );
      if (r.error) return setAviso({ tono: "mal", texto: r.error });
      setLineas([]);
      setRemito("");
      setFactura(FACTURA_VACIA);
      // Que al recargar no vuelva a aparecer el pedido ya cargado.
      if (pedido.length) window.history.replaceState(null, "", "/panel/compras");
      setAviso({ tono: "bien", texto: r.ok ?? "Compra registrada." });
    });
  }

  return (
    <div>
      <div>
        <label className="block text-xs sm:max-w-sm">
          Proveedor
          <select value={proveedor ?? ""} onChange={(e) => setProveedor(Number(e.target.value) || null)} className="campo mt-1">
            <option value="">Sin proveedor</option>
            {proveedores.map((pv) => (
              <option key={pv.id} value={pv.id}>
                {pv.nombre}
              </option>
            ))}
          </select>
        </label>
      </div>

      <details className="mt-3 rounded-xl border border-marino/10 p-3" open>
        <summary className="cursor-pointer text-sm font-semibold">Datos de la factura del proveedor (opcional)</summary>
        <p className="mt-1 mb-3 text-xs text-marino/60">Quedan guardados con la compra y los podés ver o corregir después.</p>
        <CamposFactura datos={factura} remito={remito} cambiar={(c) => setFactura((f) => ({ ...f, ...c }))} cambiarRemito={setRemito} sumaProductos={lineas.reduce((t, l) => t + l.cantidad * l.costo, 0)} />
      </details>

      <label className="mt-3 block text-xs" htmlFor="buscar-compra">
        Producto: escribí el nombre o el código, o leelo con la pistola o la cámara
      </label>
      <div className="relative mt-1 flex flex-wrap gap-2">
        <ConVoz className="min-w-0 flex-1">
          <input
            id="buscar-compra"
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (sugeridos.length === 1 && !hallado.aprox) sumar(sugeridos[0]);
              }
            }}
            autoComplete="off"
            placeholder="Ej.: yerba o 7790…"
            className="campo pr-12"
          />
        </ConVoz>
        <BotonLector onCodigo={porCamara} className="flex shrink-0 items-center gap-1.5 rounded-xl border border-marino/20 bg-white px-3 text-sm font-semibold text-marino hover:bg-marino/5" />
        {sugeridos.length ? (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-xl border border-marino/15 bg-white py-1 text-sm text-marino shadow-xl">
            {hallado.aprox ? (
              <li>
                <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="px-3 py-1.5" />
              </li>
            ) : null}
            {sugeridos.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => sumar(p)} className="flex w-full justify-between gap-3 px-3 py-2 text-left hover:bg-naranja/10">
                  <span className="min-w-0 truncate font-semibold">{p.nombre}</span>
                  <span className="shrink-0 text-xs text-marino/60">hay {p.exacto ? textoCantidad(p.stock ?? 0, p.unidad) : "s/cant."}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : busca.trim() ? (
          <p className="basis-full text-xs text-marino/60">No hay productos con eso. Cargalo primero en Productos y stock.</p>
        ) : null}
      </div>

      {delProveedor.length ? (
        <div className="mt-2">
          <p className="text-xs text-marino/60">Lo que te trae este proveedor:</p>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {delProveedor.map((p) => (
              <button key={p.id} type="button" onClick={() => sumar(p)} className="rounded-full border border-marino/15 px-2.5 py-1 text-xs hover:bg-marino/5">
                + {p.nombre}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mt-4 overflow-x-auto rounded-xl border border-marino/10">
        {/* En el celular cada producto es una tarjeta (sin columnas que no entran). */}
        <table className="block w-full text-sm sm:table">
          <thead className="hidden bg-marino/5 text-left text-xs text-marino/70 sm:table-header-group">
            <tr>
              <th className="px-3 py-2 font-medium">Producto</th>
              <th className="px-2 py-2 font-medium">Cantidad</th>
              <th className="px-2 py-2 font-medium">Precio de compra c/u</th>
              {conVencimiento ? <th className="px-2 py-2 font-medium">Vence (opcional)</th> : null}
              <th className="px-3 py-2 text-right font-medium">Subtotal</th>
              <th />
            </tr>
          </thead>
          <tbody className="block divide-y divide-marino/10 sm:table-row-group">
            {lineas.length ? (
              lineas.map((l) => (
                <tr key={l.producto.id} className="relative grid grid-cols-2 gap-x-3 gap-y-2 px-3 py-3 sm:table-row sm:p-0">
                  <td className="col-span-2 pr-9 sm:px-3 sm:py-2">
                    <p className="font-semibold">{l.producto.nombre}</p>
                    <p className="text-xs text-marino/60">
                      Stock {textoCantidad(l.producto.exacto ? (l.producto.stock ?? 0) : 0)} → {textoCantidad((l.producto.exacto ? (l.producto.stock ?? 0) : 0) + l.cantidad, l.producto.unidad)}
                    </p>
                  </td>
                  <td className="sm:px-2 sm:py-2">
                    <span className="mb-0.5 block text-xs text-marino/60 sm:hidden">Cantidad</span>
                    <CampoCantidad
                      valor={l.cantidad}
                      alCambiar={(n) => cambiar(l.producto.id, { cantidad: n })}
                      unidad={l.producto.unidad}
                      aria-label={`Cantidad de ${l.producto.nombre}`}
                      className="campo w-full py-1.5 sm:w-20"
                    />
                  </td>
                  <td className="sm:px-2 sm:py-2 sm:whitespace-nowrap">
                    <span className="mb-0.5 block text-xs text-marino/60 sm:hidden">Precio de compra {vaSuelto(l.producto.unidad) ? UNIDADES[unidadDe(l.producto.unidad)].t.toLowerCase() : "c/u"}</span>
                    <input
                      value={l.costo}
                      onChange={(e) => cambiar(l.producto.id, { costo: Math.max(0, Number(e.target.value.replace(",", ".")) || 0) })}
                      inputMode="decimal"
                      aria-label={`Costo de ${l.producto.nombre}`}
                      className="campo w-full py-1.5 sm:w-22"
                    />
                    {vaSuelto(l.producto.unidad) ? <span className="ml-1 hidden text-xs sm:inline">{porUnidad(l.producto.unidad)}</span> : null}
                  </td>
                  {conVencimiento ? (
                    <td className="sm:px-2 sm:py-2">
                      <span className="mb-0.5 block text-xs text-marino/60 sm:hidden">Vence (opcional)</span>
                      <input type="date" value={l.vence} onChange={(e) => cambiar(l.producto.id, { vence: e.target.value })} aria-label={`Vencimiento de ${l.producto.nombre}`} className="campo w-full py-1.5 sm:w-36" />
                    </td>
                  ) : null}
                  <td className={`${conVencimiento ? "" : "col-span-2 "}self-end text-right font-semibold whitespace-nowrap sm:px-3 sm:py-2`}>
                    <span className="block text-xs font-normal text-marino/60 sm:hidden">Subtotal</span>
                    {plata(l.cantidad * l.costo)}
                  </td>
                  <td className="absolute right-2 top-2 sm:static sm:pr-2">
                    <button type="button" onClick={() => setLineas((ls) => ls.filter((x) => x !== l))} aria-label={`Sacar ${l.producto.nombre}`} className="grid h-8 w-8 place-items-center rounded-lg text-marino/50 hover:bg-marino/5">
                      ✕
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr className="block sm:table-row">
                <td colSpan={6} className="block px-3 py-6 text-center text-marino/55 sm:table-cell">
                  Sumá los productos del remito.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          Total de la compra: <b className="text-lg">{plata(total)}</b>
        </p>
        <button type="button" onClick={guardar} disabled={!lineas.length || guardando} className="boton rounded-xl px-5 py-2.5 text-sm font-bold">
          {guardando ? "Registrando…" : "Registrar compra"}
        </button>
      </div>
      <p className="mt-1 text-xs text-marino/60">Al registrarla, el stock sube y queda en el historial. El precio de compra viene puesto de tu lista de precios de compra; si lo cambiás, la lista se actualiza sola. Es solo para vos: no se muestra en la web. Si ponés la fecha de vencimiento, te avisamos antes en Vencimientos.</p>
      {aviso ? (
        <p role={aviso.tono === "mal" ? "alert" : "status"} className={`mt-3 rounded-xl px-3 py-2 text-sm ${aviso.tono === "bien" ? "bg-[#15803d]/12 text-[#15803d]" : "bg-[#c92a2a]/12 text-[#c92a2a]"}`}>
          {aviso.texto}
        </p>
      ) : null}
    </div>
  );
}
