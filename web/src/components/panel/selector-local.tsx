"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { elegirLocal } from "@/app/panel/sucursales/acciones";

// Con qué local se trabaja en el panel (si tiene más de uno). Al elegir otro,
// el panel entero pasa a mostrar ese local.
export function SelectorLocal({ locales, actual, className = "" }: { locales: { id: number; nombre: string; direccion: string }[]; actual: number; className?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const ruta = usePathname();
  // Nombres repetidos (la misma marca en varias direcciones): se suma la dirección.
  const repetido = (n: string) => locales.filter((l) => l.nombre === n).length > 1;
  return (
    <form ref={form} action={elegirLocal} className={className}>
      <input type="hidden" name="volver" value={ruta.startsWith("/panel/comprobante") || ruta.startsWith("/panel/factura/") ? "/panel" : ruta} />
      <label className="block">
        <span className="sr-only">Local</span>
        <select
          name="local"
          defaultValue={actual}
          onChange={() => form.current?.requestSubmit()}
          className="w-full cursor-pointer truncate rounded-lg border border-white/20 bg-white/10 px-2 py-1 text-xs font-semibold text-white [&>option]:text-marino"
        >
          {locales.map((l) => (
            <option key={l.id} value={l.id}>
              {repetido(l.nombre) ? `${l.nombre} · ${l.direccion}` : l.nombre}
            </option>
          ))}
        </select>
      </label>
      <noscript>
        <button className="mt-1 text-xs underline">Cambiar</button>
      </noscript>
    </form>
  );
}
