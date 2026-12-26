"use client";

import Link from "next/link";
import { ConVoz } from "@/components/con-voz";
import { VerMas } from "@/components/panel/ver-mas";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { useState, useTransition } from "react";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo, normalizar } from "@/lib/busqueda";

import { plataExacta } from "@/lib/formato";
import { costoPedido, cuandoPedido, pedidoVigente, type PedidoAnotado } from "@/lib/panel/pedidos";
import { anotarPedido, desmarcarPedido } from "../gestion-acciones";
import { ElegirProveedor, type Proveedor } from "./elegir-proveedor";
import { textoEsperan } from "@/lib/panel/esperas";
import { ajustar, cantidadDe, redondear3, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

export type ItemPedido = {
  id: number;
  nombre: string;
  codigo: string | null;
  unidad: string;
  stock: number;
  minimo: number | null;
  maximo?: number | null; // hasta cuánto quiere tener
  quedaCorto?: boolean; // ni con el máximo llega a la entrega siguiente
  activo: boolean;
  sugerido: number;
  costo?: number | null; // último precio de compra
  ritmo?: string | null; // "vendés 2 por día · alcanza para 3 días"
  esperan?: number; // clientes que tocaron "Avisame cuando haya"
  seTermina?: boolean; // no bajó del mínimo, pero no llega a la entrega siguiente
};
// Cualquier producto con cantidad exacta, para sumar al pedido aunque no esté bajo.
export type ItemCatalogo = ItemPedido & { proveedor: number | null };

// El pedido a un proveedor: se puede cambiar cuánto pedir o sacar productos
// antes de mandarlo por WhatsApp (o copiarlo). Cuando llega, se carga la
// compra con lo pedido ya puesto.
export function PedidoProveedor({
  comercio,
  pedidoGuardado,
  ultimaCompra,
  proveedor,
  items: bajos,
  proveedores,
  catalogo,
}: {
  comercio: string;
  pedidoGuardado: PedidoAnotado | null;
  ultimaCompra: string | null;
  proveedor: { id: number; contacto: string | null; whatsapp: string | null } | null;
  items: ItemPedido[];
  proveedores: Proveedor[];
  catalogo: ItemCatalogo[];
}) {
  // Lo que está bajo, más lo que se sumó a mano con el buscador.
  const [sumados, setSumados] = useState<ItemPedido[]>([]);
  const items = [...bajos, ...sumados.filter((s) => !bajos.some((b) => b.id === s.id))];
  const [busca, setBusca] = useState("");
  const buscando = !!normalizar(busca);
  const ya = new Set(items.map((i) => i.id));
  const hallado = !buscando
    ? null
    : buscarCorrigiendo(
        catalogo
          .filter((p) => !ya.has(p.id))
          // Primero los de este proveedor.
          .sort((x, y) => Number(y.proveedor === (proveedor?.id ?? null)) - Number(x.proveedor === (proveedor?.id ?? null))),
        (p) => p.nombre,
        busca,
      );
  const encontrados = hallado?.lista.slice(0, 8) ?? [];
  // "Ya lo pedí": queda en la base (lo ve todo el equipo) hasta que se carga
  // una compra de este proveedor. Mientras se guarda se muestra lo nuevo
  // ("cambio"); si falla, vuelve a lo que había.
  const [cambio, setCambio] = useState<{ p: PedidoAnotado | null } | null>(null);
  const [errorPedido, setErrorPedido] = useState<string | null>(null);
  const [, empezar] = useTransition();
  const pedido = pedidoVigente(cambio ? cambio.p : pedidoGuardado, ultimaCompra);
  // Lo que se cambió a mano; lo demás sigue a la sugerencia (que cambia al guardar un mínimo o un máximo).
  const [aMano, setCant] = useState<Record<number, string>>({});
  const cant: Record<number, string> = Object.fromEntries(items.map((p) => [p.id, aMano[p.id] ?? String(p.sugerido)]));
  const [fuera, setFuera] = useState<Set<number>>(new Set());
  const [nota, setNota] = useState("");
  const [verTexto, setVerTexto] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const elegidos = items.filter((p) => !fuera.has(p.id) && Number(cant[p.id]) > 0).map((p) => ({ ...p, n: ajustar(Number(cant[p.id]), p.unidad) }));
  const estimado = costoPedido(elegidos);
  const texto =
    `Hola${proveedor?.contacto ? ` ${proveedor.contacto}` : ""}, te paso el pedido de ${comercio}:\n` +
    elegidos.map((p) => `• ${cantidadDe(p.n, p.unidad, p.nombre)}${p.codigo ? ` (${p.codigo})` : ""}`).join("\n") +
    (nota.trim() ? `\n${nota.trim()}` : "") +
    "\n¡Gracias!";
  const llego = `/panel/compras?${new URLSearchParams({
    ...(proveedor ? { proveedor: String(proveedor.id) } : {}),
    pedido: elegidos.map((p) => `${p.id}x${p.n}`).join(","),
  })}`;

  function guardar(p: PedidoAnotado | null, accion: () => Promise<{ error?: string }>) {
    setCambio({ p });
    setErrorPedido(null);
    empezar(async () => {
      try {
        const r = await accion();
        if (r.error) setErrorPedido(r.error);
      } catch {
        setErrorPedido("No pudimos guardarlo. Revisá la conexión y probá de nuevo.");
      }
      // Lo que vale ahora es lo que trae la página al recargarse.
      setCambio(null);
    });
  }
  function anotar(conItems: { id: number; n: number }[]) {
    const items = Object.fromEntries(conItems.map((p) => [String(p.id), p.n]));
    const costo = costoPedido(conItems.map((p) => ({ n: p.n, costo: costoDe.get(p.id) }))).total;
    guardar({ en: new Date().toISOString(), items }, () => anotarPedido(proveedor?.id ?? null, items, costo || null));
  }
  const costoDe = new Map(items.map((p) => [p.id, p.costo]));
  function desmarcar() {
    guardar(null, () => desmarcarPedido(proveedor?.id ?? null));
  }

  function alternar(id: number) {
    setFuera((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function sumar(p: ItemCatalogo) {
    setSumados((s) => [...s, p]);
    // Si ya está en su máximo se sugiere 0, pero si lo suma a mano es porque lo quiere.
    setCant((c) => ({ ...c, [p.id]: String(p.sugerido || (vaSuelto(p.unidad) ? 0.5 : 1)) }));
    setFuera((f) => {
      const n = new Set(f);
      n.delete(p.id);
      return n;
    });
    setBusca("");
  }
  const todosElegidos = items.every((p) => !fuera.has(p.id));

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      anotar(elegidos);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setVerTexto(true);
    }
  }

  const cuantosPedidos = pedido ? Object.keys(pedido.items).length : 0;
  return (
    <>
      {pedido ? (
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-[#15803d]/10 px-3 py-2 text-sm text-[#166534]">
          <p className="min-w-0 flex-1">
            <b>✓ Ya se pidió {cuandoPedido(pedido.en)}</b>
            {cuantosPedidos ? ` (${cuantosPedidos} ${cuantosPedidos === 1 ? "producto" : "productos"})` : ""}. Se borra solo cuando cargás lo que llegó.
          </p>
          <button type="button" onClick={desmarcar} className="text-xs font-semibold underline">
            Desmarcar
          </button>
        </div>
      ) : null}
      {errorPedido ? (
        <p role="alert" className="mt-3 rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm text-[#a61e1e]">
          {errorPedido}
        </p>
      ) : null}
      {!proveedor && bajos.length > 1 ? (
        <div className="mt-3 rounded-xl bg-naranja/8 px-3 py-2 text-sm">
          <p className="font-semibold">¿A quién se los pedís?</p>
          <p className="text-xs text-marino/65">Elegí el proveedor de todos juntos acá y tocá Guardar, o el de cada uno en la lista de abajo.</p>
          <ElegirProveedor className="mt-1.5" productos={bajos.map((p) => p.id)} proveedores={proveedores} etiqueta="Proveedor de todos estos productos" varios />
        </div>
      ) : null}
      <div className="mt-3 flex items-center justify-between text-xs">
        <button type="button" onClick={() => setFuera(todosElegidos ? new Set(items.map((p) => p.id)) : new Set())} className="font-semibold underline">
          {todosElegidos ? "Sacar todos" : "Elegir todos"}
        </button>
        <span className="text-marino/60">
          {elegidos.length} de {items.length} en el pedido
        </span>
      </div>
      <VerMas inicial={8} className="mt-1 divide-y divide-marino/10">
        {items.map((p) => {
          const sale = !fuera.has(p.id);
          return (
            <li key={p.id} className={`flex items-center gap-3 py-2 text-sm ${sale ? "" : "opacity-50"}`}>
              <input type="checkbox" checked={sale} onChange={() => alternar(p.id)} aria-label={`Pedir ${p.nombre}`} className="h-4 w-4 shrink-0 accent-[#c2410c]" />
              <div className="min-w-0 flex-1">
                <p className={`truncate font-semibold ${sale ? "" : "line-through"}`}>{p.nombre}</p>
                <p className="text-xs text-marino/60">
                  {p.stock <= 0 ? <b className="text-[#c92a2a]">Sin stock</b> : `Quedan ${textoCantidad(p.stock, p.unidad)}`} · {p.minimo != null ? `mínimo ${textoCantidad(p.minimo, p.unidad)}` : "sin mínimo"}
                  {p.maximo != null ? ` · máximo ${textoCantidad(p.maximo, p.unidad)}` : ""}
                  {p.activo ? "" : " · oculto en la web"}
                  {pedido?.items[p.id] ? <b className="text-[#15803d]"> · pedido: {textoCantidad(pedido.items[p.id], p.unidad)}</b> : null}
                </p>
                {p.esperan ? <p className="text-xs font-semibold text-[#b45309]">{textoEsperan(p.esperan)}</p> : null}
                {p.ritmo || p.seTermina ? (
                  <p className="text-xs text-marino/60">
                    {p.seTermina ? <b className="text-[#b45309]">Se termina antes de que vuelva el proveedor</b> : null}
                    {p.seTermina && p.ritmo ? " · " : null}
                    {p.ritmo}
                  </p>
                ) : null}
                {p.maximo != null && sale && redondear3(Math.max(p.stock, 0) + (Number(cant[p.id]) || 0)) > p.maximo ? (
                  <p className="text-xs font-semibold text-[#b45309]">Con esto pasás tu máximo de {textoCantidad(p.maximo, p.unidad)}.</p>
                ) : p.quedaCorto ? (
                  <p className="text-xs text-[#b45309]">Tu máximo no alcanza hasta la próxima entrega: quizás te convenga subirlo.</p>
                ) : null}
                {!proveedor && bajos.some((b) => b.id === p.id) ? (
                  <ElegirProveedor className="mt-1" productos={[p.id]} proveedores={proveedores} etiqueta={`Proveedor de ${p.nombre}`} />
                ) : null}
              </div>
              <label className="flex shrink-0 items-center gap-1 text-xs">
                Pedir
                <input
                  type="number"
                  inputMode={vaSuelto(p.unidad) ? "decimal" : "numeric"}
                  step={vaSuelto(p.unidad) ? 0.5 : 1}
                  min={vaSuelto(p.unidad) ? 0.5 : 1}
                  max={99999}
                  value={cant[p.id] ?? ""}
                  disabled={!sale}
                  onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))}
                  aria-label={`Cuánto pedir de ${p.nombre}`}
                  className="campo w-16 px-2 py-1 text-center text-base font-bold"
                />
                {vaSuelto(p.unidad) ? UNIDADES[unidadDe(p.unidad)].sufijo : null}
              </label>
            </li>
          );
        })}
      </VerMas>

      {/* Sumar algo que no está bajo (por ejemplo, para aprovechar el viaje del proveedor). */}
      <div className="relative mt-2">
        <ConVoz>
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="+ Sumar otro producto al pedido…"
            aria-label="Sumar otro producto al pedido"
            className="campo py-1.5 text-sm pr-12"
          />
        </ConVoz>
        {buscando ? (
          <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-xl bg-white text-sm shadow-lg ring-1 ring-marino/15">
            {hallado?.aprox ? (
              <li>
                <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} className="px-3 py-1.5" />
              </li>
            ) : null}
            {encontrados.length ? (
              encontrados.map((p) => (
                <li key={p.id}>
                  <button type="button" onClick={() => sumar(p)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-marino/5">
                    <span className="min-w-0 flex-1 truncate font-semibold">{p.nombre}</span>
                    <span className="shrink-0 text-xs text-marino/60">quedan {textoCantidad(p.stock, p.unidad)}</span>
                  </button>
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-marino/60">No hay otro producto con ese nombre.</li>
            )}
          </ul>
        ) : null}
      </div>

      <input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        maxLength={200}
        placeholder="Agregar algo al mensaje (opcional)"
        aria-label="Agregar algo al mensaje"
        className="campo mt-2 py-1.5 text-xs"
      />

      {elegidos.length ? (
        <p className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
          <span className="text-marino/65">Costo estimado</span>
          <span>
            {estimado.total ? <b className="text-base">{plataExacta(estimado.total)}</b> : <b>Sin precios de compra</b>}
            {estimado.sinPrecio && estimado.total ? (
              <span className="ml-1 text-xs text-marino/60">
                + {estimado.sinPrecio} {estimado.sinPrecio === 1 ? "producto" : "productos"} sin precio
              </span>
            ) : null}
          </span>
          <span className="w-full text-xs text-marino/55">Con el último precio que pagaste. No va en el mensaje al proveedor.</span>
        </p>
      ) : null}

      {verTexto ? <pre className="mt-2 rounded-xl bg-marino/5 p-3 font-sans text-xs whitespace-pre-wrap">{texto}</pre> : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {elegidos.length ? (
          <BotonWhatsapp telefono={proveedor?.whatsapp} texto={texto} alEnviar={() => anotar(elegidos)} className="inline-flex items-center gap-2 rounded-xl bg-[#25d366] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1ebe5a]">
            Mandar pedido por WhatsApp
          </BotonWhatsapp>
        ) : (
          <span className="rounded-xl bg-marino/10 px-4 py-2 text-sm font-semibold text-marino/50">Elegí qué pedir</span>
        )}
        <button type="button" onClick={copiar} disabled={!elegidos.length} className="rounded-xl border border-marino/20 px-3 py-2 text-sm font-semibold hover:bg-marino/5 disabled:opacity-50">
          {copiado ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button type="button" onClick={() => setVerTexto((v) => !v)} className="px-1 py-2 text-xs underline">
          {verTexto ? "Ocultar mensaje" : "Ver mensaje"}
        </button>
        {!pedido && elegidos.length ? (
          // Para cuando se pide en persona o por teléfono.
          <button type="button" onClick={() => anotar(elegidos)} className="px-1 py-2 text-xs underline">
            Ya lo pedí
          </button>
        ) : null}
        {elegidos.length ? (
          <Link href={llego} className="ml-auto rounded-xl px-3 py-2 text-sm font-semibold text-[#c2410c] hover:bg-naranja/10">
            Llegó el pedido →
          </Link>
        ) : null}
      </div>
      {proveedor && !proveedor.whatsapp ? (
        <p className="mt-2 text-xs text-marino/60">
          Este proveedor no tiene WhatsApp cargado: vas a elegir el contacto al mandarlo.{" "}
          <Link href={`/panel/compras/proveedor/${proveedor.id}`} className="underline">
            Cargarle el número
          </Link>
        </p>
      ) : null}
    </>
  );
}
