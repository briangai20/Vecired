"use client";

import { useState, type ReactNode } from "react";
import { enlaceWhatsapp } from "@/lib/panel/gestion";

// Botón de WhatsApp del panel: antes de mandar, muestra el mensaje armado
// para que el comerciante lo cambie si quiere (y el número, si hace falta).
// Recién al tocar "Abrir WhatsApp" se abre el chat con el texto final.
export function BotonWhatsapp({
  telefono,
  texto,
  children,
  className = "",
  titulo = "Mensaje por WhatsApp",
  alEnviar,
  conNumero = true,
}: {
  telefono?: string | null;
  texto: string;
  children: ReactNode;
  className?: string;
  titulo?: string;
  alEnviar?: (texto: string) => void; // por ejemplo, anotar "ya se pidió"
  conNumero?: boolean; // dejar cambiar el número (los grupos o reenvíos no lo necesitan)
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={className}>
        {children}
      </button>
      {abierto ? <VentanaWhatsapp telefono={telefono ?? ""} texto={texto} titulo={titulo} conNumero={conNumero} alCerrar={() => setAbierto(false)} alEnviar={alEnviar} /> : null}
    </>
  );
}

function VentanaWhatsapp({
  telefono,
  texto,
  titulo,
  conNumero,
  alCerrar,
  alEnviar,
}: {
  telefono: string;
  texto: string;
  titulo: string;
  conNumero: boolean;
  alCerrar: () => void;
  alEnviar?: (texto: string) => void;
}) {
  const [mensaje, setMensaje] = useState(texto);
  const [numero, setNumero] = useState(telefono);
  const [copiado, setCopiado] = useState(false);

  function abrir() {
    window.open(enlaceWhatsapp(numero, mensaje), "_blank", "noopener,noreferrer");
    alEnviar?.(mensaje);
    alCerrar();
  }
  async function copiar() {
    try {
      await navigator.clipboard.writeText(mensaje);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* el texto está a la vista para copiarlo a mano */
    }
  }

  return (
    <div className="fixed inset-0 z-[100] grid place-items-center bg-black/55 p-4" onClick={alCerrar}>
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-wa" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg rounded-2xl bg-white p-5 text-left text-marino shadow-2xl">
        <p id="titulo-wa" className="text-lg font-bold">
          {titulo}
        </p>
        <p className="mt-0.5 text-xs text-marino/65">Revisá el mensaje y cambialo si querés antes de mandarlo.</p>
        {conNumero ? (
          <label className="mt-3 block text-xs font-semibold">
            WhatsApp
            <input
              value={numero}
              onChange={(e) => setNumero(e.target.value)}
              inputMode="tel"
              placeholder="Vacío: elegís el chat en WhatsApp"
              className="campo mt-1 py-1.5 font-normal"
            />
          </label>
        ) : null}
        <label className="mt-3 block text-xs font-semibold">
          Mensaje
          <textarea value={mensaje} onChange={(e) => setMensaje(e.target.value)} rows={Math.min(14, Math.max(5, mensaje.split("\n").length + 1))} className="campo mt-1 font-normal leading-snug" />
        </label>
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
          <button type="button" onClick={() => setMensaje(texto)} disabled={mensaje === texto} className="mr-auto text-xs underline disabled:opacity-40">
            Volver al mensaje original
          </button>
          <button type="button" onClick={copiar} className="rounded-xl border border-marino/25 px-3 py-2 text-sm hover:bg-marino/5">
            {copiado ? "¡Copiado!" : "Copiar"}
          </button>
          <button type="button" onClick={alCerrar} className="rounded-xl border border-marino/25 px-3 py-2 text-sm hover:bg-marino/5">
            Cancelar
          </button>
          <button type="button" onClick={abrir} disabled={!mensaje.trim()} className="rounded-xl bg-[#25d366] px-4 py-2 text-sm font-bold text-white hover:bg-[#1ebe5a] disabled:opacity-50">
            Abrir WhatsApp
          </button>
        </div>
      </div>
    </div>
  );
}
