"use client";

import { useEffect, useRef, useState } from "react";
import { plata } from "@/lib/formato";
import { cancelarCobro, estadoCobro } from "@/app/panel/mercadopago/acciones";

type MedioMP = "debito" | "credito" | "qr";

// Cuadro con el QR de Mercado Pago: el cliente lo escanea con la app de
// Mercado Pago o la de su banco, y cuando paga se avisa (onPagado) para
// registrar la venta. Pregunta cada 3 segundos cómo va.
export function CobroQR({
  comercioId,
  cobro,
  qr,
  monto,
  onPagado,
  onCerrar,
  onOtro,
}: {
  comercioId: number;
  cobro: number;
  qr: string;
  monto: number;
  onPagado: (medio: MedioMP) => void;
  onCerrar: () => void; // se canceló: vuelve a la venta
  onOtro: () => void; // venció o se rechazó: generar otro QR
}) {
  const [imagen, setImagen] = useState("");
  const [estado, setEstado] = useState<"esperando" | "vencido" | "rechazado" | "cancelando">("esperando");
  const [error, setError] = useState("");
  const avisado = useRef(false);
  const pagado = (m: MedioMP) => {
    if (avisado.current) return;
    avisado.current = true;
    onPagado(m);
  };

  useEffect(() => {
    let vigente = true;
    void import("qrcode")
      .then((q) => q.toDataURL(qr, { margin: 1, width: 480, errorCorrectionLevel: "M", color: { dark: "#000000", light: "#ffffff" } }))
      .then((d) => vigente && setImagen(d));
    return () => {
      vigente = false;
    };
  }, [qr]);

  useEffect(() => {
    if (estado !== "esperando") return;
    let vigente = true;
    let espera: ReturnType<typeof setTimeout>;
    const preguntar = async () => {
      try {
        const r = await estadoCobro(comercioId, cobro);
        if (!vigente) return;
        if (r.estado === "pagado") return pagado(r.medio ?? "qr");
        if (r.estado === "vencido" || r.estado === "cancelado") return setEstado("vencido");
        if (r.estado === "rechazado") return setEstado("rechazado");
        setError(r.error ?? "");
      } catch {
        // Sin conexión un momento: se vuelve a preguntar.
      }
      if (vigente) espera = setTimeout(preguntar, 3000);
    };
    espera = setTimeout(preguntar, 2500);
    return () => {
      vigente = false;
      clearTimeout(espera);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cobro, comercioId, estado]);

  async function cancelar() {
    setEstado("cancelando");
    const r = await cancelarCobro(comercioId, cobro).catch(() => ({ error: "No pudimos cancelarlo. Probá de nuevo." }) as { pagado?: boolean; error?: string });
    if ("pagado" in r && r.pagado) return pagado("qr");
    if (r.error) {
      setError(r.error);
      return setEstado("esperando");
    }
    onCerrar();
  }

  return (
    <div className="fixed inset-0 z-[90] grid place-items-center bg-black/60 p-4">
      <div role="dialog" aria-modal="true" aria-labelledby="titulo-qr" className="w-full max-w-sm rounded-2xl bg-white p-5 text-center text-marino shadow-2xl">
        <p id="titulo-qr" className="text-sm font-semibold text-marino/70">
          Cobrar con QR
        </p>
        <p className="text-3xl font-black">{plata(monto)}</p>
        {estado === "vencido" || estado === "rechazado" ? (
          <div className="mt-4 rounded-xl bg-[#b42318]/10 p-4 text-sm">
            <p className="font-bold">{estado === "vencido" ? "El QR venció sin que se pagara." : "Mercado Pago rechazó el pago."}</p>
            <p className="mt-1">La venta no se registró. Podés generar otro QR o elegir otro medio de pago.</p>
          </div>
        ) : (
          <>
            <div className="mx-auto mt-3 aspect-square w-full max-w-[17rem] rounded-xl border border-marino/10 bg-white p-2">
              {imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={imagen} alt={`Código QR para pagar ${plata(monto)}`} className="h-full w-full" />
              ) : (
                <div className="h-full w-full animate-pulse rounded-lg bg-marino/10" />
              )}
            </div>
            <p className="mt-3 text-sm">Que lo escanee con la app de <b>Mercado Pago</b> o la de su <b>banco</b>.</p>
            <p role="status" className="mt-2 flex items-center justify-center gap-2 text-sm text-marino/70">
              <span className="inline-block h-2.5 w-2.5 animate-pulse rounded-full bg-naranja-vivo" aria-hidden />
              {estado === "cancelando" ? "Cancelando…" : "Esperando el pago…"}
            </p>
          </>
        )}
        {error ? (
          <p role="alert" className="mt-2 text-sm text-[#b42318]">
            {error}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {estado === "vencido" || estado === "rechazado" ? (
            <>
              <button type="button" onClick={onOtro} className="boton rounded-xl px-4 py-2 text-sm font-semibold">
                Generar otro QR
              </button>
              <button type="button" onClick={onCerrar} className="rounded-xl border border-marino/25 px-4 py-2 text-sm font-medium hover:bg-marino/5">
                Volver a la venta
              </button>
            </>
          ) : (
            <button type="button" onClick={cancelar} disabled={estado === "cancelando"} className="rounded-xl border border-marino/25 px-4 py-2 text-sm font-medium hover:bg-marino/5 disabled:opacity-60">
              Cancelar el cobro
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
