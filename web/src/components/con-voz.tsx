"use client";

import { useRef } from "react";
import { BotonVoz } from "./boton-voz";

// Le suma el micrófono a un campo de búsqueda: <ConVoz><input … /></ConVoz>.
// Escribe en el campo como si se tipeara, así cada buscador sigue igual.
// Nunca elige ni agrega nada: solo busca lo que se dijo.
export function ConVoz({
  children,
  className = "",
  enviar = false,
  apagado = false,
}: {
  children: React.ReactNode;
  /** Dónde va y cuánto ocupa (el campo de adentro toma todo el ancho). */
  className?: string;
  /** Al terminar de hablar manda el formulario (los que buscan con un botón). */
  enviar?: boolean;
  apagado?: boolean;
}) {
  const caja = useRef<HTMLSpanElement>(null);

  function escribir(texto: string) {
    const campo = caja.current?.querySelector("input");
    if (!campo || campo.disabled) return null;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(campo, texto);
    campo.dispatchEvent(new Event("input", { bubbles: true }));
    return campo;
  }

  function terminar(texto: string) {
    const campo = escribir(texto);
    if (!campo) return;
    // En la compu el cursor vuelve al campo (si no, el lector de códigos tocaría
    // el micrófono). En el celular no, para que no se abra el teclado.
    if (window.matchMedia("(hover: hover) and (pointer: fine)").matches) campo.focus();
    if (enviar) campo.form?.requestSubmit();
  }

  return (
    <span ref={caja} className={`relative block ${className}`}>
      {children}
      <BotonVoz alEscuchar={escribir} alTerminar={terminar} apagado={apagado} className="absolute inset-y-0 right-1 my-auto max-h-full" />
    </span>
  );
}
