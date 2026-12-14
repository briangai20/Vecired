"use client";

import { useRef } from "react";
import { BotonLector } from "@/components/gestion/lector-codigo";

// Campo del código de barras del producto, con un botón para leerlo con la
// cámara del celular (o escribirlo, o leerlo con la pistola lectora).
export function CampoCodigo({ valor }: { valor?: string | null }) {
  const campo = useRef<HTMLInputElement>(null);
  return (
    <span className="mt-1 flex gap-1.5">
      <input ref={campo} name="codigo" defaultValue={valor ?? ""} maxLength={60} className="campo min-w-0 flex-1" placeholder="Leelo o escribilo" />
      <BotonLector
        unaVez
        textoSiempre
        etiqueta="Leer el código de barras del producto con la cámara"
        className="flex shrink-0 items-center gap-1.5 rounded-xl border border-(--t-borde) px-2.5 text-xs font-semibold hover:bg-(--t-capa-2)"
        onCodigo={(codigo) => {
          const c = campo.current;
          if (c) {
            c.value = codigo;
            // Avisa que el formulario cambió (para "Guardar todo").
            c.dispatchEvent(new Event("input", { bubbles: true }));
          }
          return codigo;
        }}
      />
    </span>
  );
}
