"use client";

import { useState } from "react";
import { guardarPDF } from "@/lib/panel/guardar-pdf";
import { leerImpresora } from "@/lib/panel/impresora";
import { pdfDeRenglones, renglonesDeTexto } from "@/lib/panel/pdf";
import { renglonesTicket, type DatosTicket } from "@/lib/panel/ticket";

// Guarda el comprobante como PDF. En el celular abre el menú de compartir
// (guardar en Archivos, mandar por WhatsApp, imprimir); en la compu lo baja.
export function BotonPDF({ ticket, texto, nombre, className, children }: { ticket?: DatosTicket; texto?: string; nombre: string; className: string; children: React.ReactNode }) {
  const [error, setError] = useState(false);
  async function guardar() {
    setError(false);
    try {
      await guardarPDF(pdfDeRenglones(ticket ? renglonesTicket(ticket, 80, leerImpresora().pie) : renglonesDeTexto(texto ?? "")), nombre);
    } catch {
      setError(true);
    }
  }
  return (
    <>
      <button type="button" onClick={guardar} className={className}>
        {children}
      </button>
      {error ? (
        <p role="alert" className="order-last w-full rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm text-[#a61e1e]">
          No pudimos armar el PDF. Probá de nuevo.
        </p>
      ) : null}
    </>
  );
}
