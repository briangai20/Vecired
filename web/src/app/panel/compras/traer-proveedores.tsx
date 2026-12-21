"use client";

import { useState, useTransition } from "react";
import { traerEstructura, type Copiado } from "@/app/panel/sucursales/acciones";

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

// Traer los proveedores (y las tareas del día) de otra sucursal del dueño.
export function TraerProveedores({ otras }: { otras: { id: number; nombre: string }[] }) {
  const [origen, setOrigen] = useState(otras[0]?.id ?? 0);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [haciendo, empezar] = useTransition();

  function traer() {
    setAviso(null);
    empezar(async () => {
      const r = await traerEstructura(origen);
      if (r.error || !r.copiado) return setAviso({ ok: false, texto: r.error ?? "No pudimos traer los datos." });
      const c: Copiado = r.copiado;
      const partes = [
        c.proveedores ? plural(c.proveedores, "proveedor", "proveedores") : "",
        c.vinculados ? `a quién se le compra ${plural(c.vinculados, "producto", "productos")}` : "",
        c.tareas ? plural(c.tareas, "tarea del día", "tareas del día") : "",
        c.codigo ? "tu código de dueño" : "",
      ].filter(Boolean);
      setAviso({ ok: true, texto: partes.length ? `Trajimos ${partes.join(", ")}.` : "Ya tenías todo: no había nada nuevo para traer." });
    });
  }

  return (
    <div className="mt-4 rounded-xl border border-dashed border-(--t-borde) p-3 text-sm">
      <p className="font-semibold">¿Son los mismos proveedores que en otra sucursal?</p>
      <p className="mt-0.5 text-xs text-(--t-suave)">Traelos de una vez, con a quién se le compra cada producto y las tareas del día. Los que ya tenés no se repiten.</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {otras.length > 1 ? (
          <select value={origen} onChange={(e) => setOrigen(Number(e.target.value))} aria-label="De qué sucursal" className="campo w-auto">
            {otras.map((o) => (
              <option key={o.id} value={o.id}>
                {o.nombre}
              </option>
            ))}
          </select>
        ) : null}
        <button type="button" onClick={traer} disabled={haciendo} className="rounded-xl border border-(--t-borde) px-3 py-1.5 text-sm font-semibold hover:bg-(--t-capa-2) disabled:opacity-70">
          {haciendo ? "Trayendo…" : `Traer de ${otras.length > 1 ? "esa sucursal" : otras[0].nombre}`}
        </button>
      </div>
      {aviso ? <p role="status" className={`mt-2 font-semibold ${aviso.ok ? "text-[#15803d]" : "text-[#b42318]"}`}>{aviso.ok ? "✔ " : "✖ "}{aviso.texto}</p> : null}
    </div>
  );
}
