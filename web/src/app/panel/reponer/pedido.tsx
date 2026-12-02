"use client";

import Link from "next/link";
import { useState } from "react";
import { enlaceWhatsapp } from "@/lib/panel/gestion";

export type ItemPedido = { id: number; nombre: string; codigo: string | null; stock: number; minimo: number | null; activo: boolean; sugerido: number };

// El pedido a un proveedor: se puede cambiar cuánto pedir o sacar productos
// antes de mandarlo por WhatsApp (o copiarlo). Cuando llega, se carga la
// compra con lo pedido ya puesto.
export function PedidoProveedor({
  comercio,
  proveedor,
  items,
}: {
  comercio: string;
  proveedor: { id: number; contacto: string | null; whatsapp: string | null } | null;
  items: ItemPedido[];
}) {
  const [cant, setCant] = useState<Record<number, string>>(() => Object.fromEntries(items.map((p) => [p.id, String(p.sugerido)])));
  const [fuera, setFuera] = useState<Set<number>>(new Set());
  const [nota, setNota] = useState("");
  const [verTexto, setVerTexto] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const elegidos = items.filter((p) => !fuera.has(p.id) && Number(cant[p.id]) > 0).map((p) => ({ ...p, n: Math.round(Number(cant[p.id])) }));
  const texto =
    `Hola${proveedor?.contacto ? ` ${proveedor.contacto}` : ""}, te paso el pedido de ${comercio}:\n` +
    elegidos.map((p) => `• ${p.n} × ${p.nombre}${p.codigo ? ` (${p.codigo})` : ""}`).join("\n") +
    (nota.trim() ? `\n${nota.trim()}` : "") +
    "\n¡Gracias!";
  const llego = `/panel/compras?${new URLSearchParams({
    ...(proveedor ? { proveedor: String(proveedor.id) } : {}),
    pedido: elegidos.map((p) => `${p.id}x${p.n}`).join(","),
  })}`;

  function alternar(id: number) {
    setFuera((f) => {
      const n = new Set(f);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setVerTexto(true);
    }
  }

  return (
    <>
      <ul className="mt-3 divide-y divide-marino/10">
        {items.map((p) => {
          const sale = !fuera.has(p.id);
          return (
            <li key={p.id} className={`flex items-center gap-3 py-2 text-sm ${sale ? "" : "opacity-50"}`}>
              <input type="checkbox" checked={sale} onChange={() => alternar(p.id)} aria-label={`Pedir ${p.nombre}`} className="h-4 w-4 shrink-0 accent-[#c2410c]" />
              <div className="min-w-0 flex-1">
                <p className={`truncate font-semibold ${sale ? "" : "line-through"}`}>{p.nombre}</p>
                <p className="text-xs text-marino/60">
                  {p.stock <= 0 ? <b className="text-[#c92a2a]">Sin stock</b> : `Quedan ${p.stock}`} · {p.minimo != null ? `mínimo ${p.minimo}` : "sin mínimo"}
                  {p.activo ? "" : " · oculto en la web"}
                </p>
              </div>
              <label className="flex shrink-0 items-center gap-1 text-xs">
                Pedir
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={99999}
                  value={cant[p.id] ?? ""}
                  disabled={!sale}
                  onChange={(e) => setCant((c) => ({ ...c, [p.id]: e.target.value }))}
                  aria-label={`Cuánto pedir de ${p.nombre}`}
                  className="campo w-16 px-2 py-1 text-center text-base font-bold"
                />
              </label>
            </li>
          );
        })}
      </ul>

      <input
        value={nota}
        onChange={(e) => setNota(e.target.value)}
        maxLength={200}
        placeholder="Agregar algo al mensaje (opcional): ej. lo paso a buscar el jueves"
        aria-label="Agregar algo al mensaje"
        className="campo mt-2 py-1.5 text-xs"
      />

      {verTexto ? <pre className="mt-2 rounded-xl bg-marino/5 p-3 font-sans text-xs whitespace-pre-wrap">{texto}</pre> : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {elegidos.length ? (
          <a
            href={enlaceWhatsapp(proveedor?.whatsapp, texto)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-[#25d366] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1ebe5a]"
          >
            Mandar pedido por WhatsApp
          </a>
        ) : (
          <span className="rounded-xl bg-marino/10 px-4 py-2 text-sm font-semibold text-marino/50">Elegí qué pedir</span>
        )}
        <button type="button" onClick={copiar} disabled={!elegidos.length} className="rounded-xl border border-marino/20 px-3 py-2 text-sm font-semibold hover:bg-marino/5 disabled:opacity-50">
          {copiado ? "¡Copiado!" : "Copiar texto"}
        </button>
        <button type="button" onClick={() => setVerTexto((v) => !v)} className="px-1 py-2 text-xs underline">
          {verTexto ? "Ocultar mensaje" : "Ver mensaje"}
        </button>
        {elegidos.length ? (
          <Link href={llego} className="ml-auto rounded-xl px-3 py-2 text-sm font-semibold text-[#c2410c] hover:bg-naranja/10">
            Llegó el pedido →
          </Link>
        ) : null}
      </div>
      {proveedor && !proveedor.whatsapp ? (
        <p className="mt-2 text-xs text-marino/60">
          Este proveedor no tiene WhatsApp cargado: vas a elegir el contacto al mandarlo.{" "}
          <Link href="/panel/compras" className="underline">
            Cargarle el número
          </Link>
        </p>
      ) : null}
    </>
  );
}
