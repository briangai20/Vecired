"use client";

import Script from "next/script";
import { useRef, useState, useTransition } from "react";
import { pagar } from "./acciones";

// Los campos de la tarjeta son de Mercado Pago (cada uno es un marco suyo):
// VeciRed no ve ni guarda el número, el vencimiento ni el código de seguridad.
type Campo = { mount: (id: string) => Campo; unmount: () => void; on: (e: string, f: (d: { bin?: string | null }) => void) => void };
type SDK = {
  fields: {
    create: (tipo: string, opciones: object) => Campo;
    createCardToken: (d: { cardholderName: string; identificationType: string; identificationNumber: string }) => Promise<{ id: string } | undefined>;
  };
  getPaymentMethods: (d: { bin: string }) => Promise<{ results: { id: string; payment_type_id: string; name: string }[] }>;
};
declare global {
  interface Window {
    MercadoPago?: new (clave: string, opciones: object) => SDK;
  }
}

const CAMPOS = [
  ["cardNumber", "mp-numero", "Número de la tarjeta", "1234 1234 1234 1234"],
  ["expirationDate", "mp-vencimiento", "Vencimiento", "MM/AA"],
  ["securityCode", "mp-codigo", "Código de seguridad", "123"],
] as const;

export function FormTarjeta({ reserva, clave, total }: { reserva: number; clave: string; total: string }) {
  const mp = useRef<SDK | null>(null);
  const [lista, setLista] = useState(false);
  const [marca, setMarca] = useState<{ id: string; nombre: string; credito: boolean } | null>(null);
  const [error, setError] = useState("");
  const [enviando, empezar] = useTransition();

  function armar() {
    if (!window.MercadoPago) return;
    try {
      const sdk = new window.MercadoPago(clave, { locale: "es-AR" });
      mp.current = sdk;
      for (const [tipo, id, , ejemplo] of CAMPOS) {
        document.getElementById(id)?.replaceChildren();
        const campo = sdk.fields.create(tipo, { placeholder: ejemplo, style: { fontSize: "16px", color: "#14213d", height: "44px" } }).mount(id);
        if (tipo === "cardNumber")
          campo.on("binChange", async ({ bin }) => {
            setMarca(null);
            if (!bin) return;
            const m = (await sdk.getPaymentMethods({ bin }).catch(() => null))?.results[0];
            if (m) setMarca({ id: m.id, nombre: m.name, credito: m.payment_type_id === "credit_card" });
          });
      }
      setLista(true);
    } catch {
      setError("No pudimos abrir el formulario de Mercado Pago. Recargá la página o pagá en el local.");
    }
  }

  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.currentTarget);
        const nombre = String(d.get("nombre")).trim();
        const dni = String(d.get("dni")).replace(/\D/g, "");
        setError("");
        if (!marca) return setError("Revisá el número de la tarjeta.");
        if (!marca.credito) return setError("Por ahora solo se puede pagar online con tarjeta de crédito. Con débito, pagá en el local.");
        if (nombre.length < 3 || dni.length < 7 || dni.length > 8) return setError("Completá el nombre como figura en la tarjeta y el DNI.");
        empezar(async () => {
          const t = await mp.current!.fields.createCardToken({ cardholderName: nombre, identificationType: "DNI", identificationNumber: dni }).catch(() => undefined);
          if (!t?.id) return setError("Revisá los datos de la tarjeta: hay algo que no coincide.");
          const r = await pagar(reserva, t.id, marca.id);
          if (r?.error) setError(r.error);
        });
      }}
    >
      <Script src="https://sdk.mercadopago.com/js/v2" onReady={armar} onError={() => setError("No pudimos cargar Mercado Pago. Revisá tu conexión y recargá la página.")} />
      <div className="grid grid-cols-2 gap-3">
        {CAMPOS.map(([tipo, id, titulo]) => (
          <div key={id} className={tipo === "cardNumber" ? "col-span-2" : ""}>
            <p className="text-xs">
              {titulo}
              {tipo === "cardNumber" && marca ? <span className="ml-2 font-bold">{marca.nombre}</span> : null}
            </p>
            <div id={id} className="mt-1 h-11 overflow-hidden rounded-xl bg-white px-3" />
          </div>
        ))}
      </div>
      <label className="block text-xs">
        Nombre como figura en la tarjeta
        <input name="nombre" autoComplete="cc-name" maxLength={80} className="campo mt-1" />
      </label>
      <label className="block text-xs">
        DNI del titular
        <input name="dni" inputMode="numeric" maxLength={11} className="campo mt-1" />
      </label>
      {marca && !marca.credito ? <p className="text-sm text-[#ffb4a2]">Esta tarjeta es de débito: por ahora se paga en el local.</p> : null}
      <button disabled={!lista || enviando} className="boton w-full rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60">
        {enviando ? "Reservando el monto…" : lista ? `Pagar ${total}` : "Cargando…"}
      </button>
      <p role="alert" className="min-h-5 text-sm text-[#ffb4a2]">
        {error}
      </p>
      <p className="text-center text-[11px] text-white/70">Los datos de la tarjeta van directo a Mercado Pago. VeciRed no los ve ni los guarda.</p>
    </form>
  );
}
