"use client";

import { useMemo, useState } from "react";
import { ConVoz } from "@/components/con-voz";
import { VerMas } from "@/components/panel/ver-mas";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { textoCantidad } from "@/lib/panel/peso";

export type Movimiento = {
  id: number;
  fecha: string; // ya formateada en hora argentina
  producto: string;
  cantidad: number;
  unidad?: string;
  quedo: number | null;
  motivo: "venta" | "venta_anulada" | "reserva" | "devolucion" | "ajuste" | "inicial" | "compra" | "vencido" | "conteo" | "perdida" | "pase" | "receta" | "elaboracion";
  quien: string;
};

const MOTIVOS: Record<Movimiento["motivo"], string> = {
  venta: "🧾 Venta en el local",
  venta_anulada: "↩️ Venta anulada",
  reserva: "🛒 Reserva de VeciRed",
  devolucion: "↩️ Devolución",
  ajuste: "✏️ Cambio a mano",
  inicial: "➕ Producto nuevo",
  compra: "🚚 Compra al proveedor",
  vencido: "🗑️ Se tiró por vencido",
  conteo: "🔢 Conteo de stock",
  perdida: "💥 Rotura o pérdida",
  pase: "🔁 Pase entre locales",
  receta: "🥪 Ingrediente de una venta",
  elaboracion: "🧑‍🍳 Elaboración",
};

// Cada cambio de stock, con el motivo: para entender por qué un producto
// tiene lo que tiene.
export function HistorialStock({ movimientos }: { movimientos: Movimiento[] }) {
  const [busca, setBusca] = useState("");
  const [motivo, setMotivo] = useState<"" | Movimiento["motivo"]>("");
  const { lista, ...hallado } = useMemo(
    () => buscarCorrigiendo(motivo ? movimientos.filter((m) => m.motivo === motivo) : movimientos, (m) => m.producto, busca),
    [busca, motivo, movimientos],
  );

  if (!movimientos.length) {
    return <p className="text-sm text-(--t-suave)">Todavía no hay cambios de stock anotados. Desde ahora queda registrado cada venta, reserva y cambio a mano.</p>;
  }
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <ConVoz className="min-w-0 flex-1 basis-48">
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar un producto…" aria-label="Buscar en el historial" className="campo pr-12" />
        </ConVoz>
        <select value={motivo} onChange={(e) => setMotivo(e.target.value as typeof motivo)} aria-label="Filtrar por motivo" className="campo w-auto">
          <option value="">Todos los motivos</option>
          {Object.entries(MOTIVOS).map(([k, t]) => (
            <option key={k} value={k}>
              {t}
            </option>
          ))}
        </select>
      </div>
      {hallado.aprox ? <AvisoCorreccion q={busca} corregida={hallado.corregida} alCorregir={setBusca} /> : null}
      <VerMas inicial={15} className="mt-3 divide-y divide-(--t-borde)">
        {lista.map((m) => (
          <li key={m.id} className="flex items-center gap-3 py-2 text-xs">
            <span className={`min-w-12 shrink-0 text-right text-sm font-black ${m.cantidad > 0 ? "text-(--t-bien)" : "text-(--t-acento)"}`}>
              {m.cantidad > 0 ? "+" : ""}
              {textoCantidad(m.cantidad, m.unidad)}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{m.producto}</p>
              <p className="text-(--t-suave)">
                {MOTIVOS[m.motivo]} · {m.quien}
              </p>
            </div>
            <div className="shrink-0 text-right text-(--t-suave)">
              <p>{m.fecha}</p>
              {m.quedo != null ? <p>Quedó en {textoCantidad(m.quedo, m.unidad)}</p> : null}
            </div>
          </li>
        ))}
      </VerMas>
      {!lista.length ? <p className="py-4 text-center text-sm text-(--t-tenue)">No hay cambios con ese filtro.</p> : null}
      <p className="mt-2 text-[11px] text-(--t-tenue)">Se muestran los últimos 300 cambios.</p>
    </div>
  );
}
