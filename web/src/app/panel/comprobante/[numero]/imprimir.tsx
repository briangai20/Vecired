"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { escucharImpresora, impresoraServidor, imprimirTicket, leerImpresora } from "@/lib/panel/impresora";
import type { DatosTicket } from "@/lib/panel/ticket";

// Con una impresora de tickets en este equipo: reimprimir el ticket angosto.
export function BotonTicket({ ticket }: { ticket: DatosTicket }) {
  const c = useSyncExternalStore(escucharImpresora, leerImpresora, impresoraServidor);
  const [error, setError] = useState<string | null>(null);
  if (c.modo === "no") return null;
  return (
    <>
      <button type="button" onClick={async () => setError((await imprimirTicket(ticket)).error ?? null)} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
        Imprimir ticket
      </button>
      {error ? (
        <p role="alert" className="order-last w-full rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm text-[#a61e1e]">
          {error}
        </p>
      ) : null}
    </>
  );
}

// La app instalada en el iPhone no puede imprimir: el botón no hacía nada.
const sinImpresion = () => (navigator as { standalone?: boolean }).standalone === true;
const noCambia = () => () => {};

// Botón para imprimir. Con `auto`, abre la impresión al llegar. Donde no se
// puede imprimir, se esconde si al lado hay un PDF (`conPDF`) o explica qué hacer.
export function BotonImprimir({ auto, conPDF }: { auto?: boolean; conPDF?: boolean }) {
  const noPuede = useSyncExternalStore(noCambia, sinImpresion, () => false);
  useEffect(() => {
    if (auto && !sinImpresion()) {
      const t = setTimeout(() => window.print(), 300);
      return () => clearTimeout(t);
    }
  }, [auto]);
  if (noPuede) return conPDF ? null : <p className="w-full text-sm">Para imprimir desde el iPhone, abrí vecired.com.ar en Safari.</p>;
  return (
    <button type="button" onClick={() => window.print()} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
      Imprimir
    </button>
  );
}
