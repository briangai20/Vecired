"use client";

import { useEffect, useRef } from "react";

// Al tocar "Duplicar", la pantalla va al formulario del producto nuevo, que ya
// tiene los datos del otro.
export function AlDuplicar({ nombre }: { nombre: string }) {
  const aviso = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const caja = aviso.current?.closest("details");
    if (caja) caja.open = true;
    caja?.scrollIntoView({ block: "start" });
    caja?.querySelector<HTMLInputElement>('input[name="nombre"]')?.focus({ preventScroll: true });
  }, []);
  return (
    <p ref={aviso} role="status" className="mt-3 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm">
      Copiamos los datos de <b>{nombre}</b>. Cambiá lo que sea distinto (nombre, talle, color, precio) y tocá Agregar producto. La cantidad, el código y la foto van vacíos.
    </p>
  );
}
