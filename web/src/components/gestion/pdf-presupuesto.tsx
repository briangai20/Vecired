"use client";

import { useState } from "react";
import { guardarPDF } from "@/lib/panel/guardar-pdf";
import { pdfPresupuesto, type LogoPDF } from "@/lib/panel/pdf-presupuesto";
import { numeroPresupuesto, type DatosPresupuesto } from "@/lib/panel/presupuestos";

const LADO = 480; // alcanza para que el logo salga nítido impreso

// El logo, en el formato que lleva un PDF. Si no se puede leer, el presupuesto sale sin logo.
async function leerLogo(url: string | null): Promise<LogoPDF | null> {
  if (!url) return null;
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const escala = Math.min(1, LADO / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const g = lienzo.getContext("2d")!;
    g.fillStyle = "#fff"; // los logos sin fondo salían en negro
    g.fillRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    const foto = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/jpeg", 0.92));
    return foto ? { bytes: new Uint8Array(await foto.arrayBuffer()), ancho: lienzo.width, alto: lienzo.height } : null;
  } catch {
    return null;
  }
}

export function BotonPDFPresupuesto({ datos, className }: { datos: DatosPresupuesto; className: string }) {
  const [estado, setEstado] = useState<"listo" | "armando" | "error">("listo");
  async function guardar() {
    setEstado("armando");
    try {
      await guardarPDF(pdfPresupuesto(datos, await leerLogo(datos.comercio.logo)), `Presupuesto ${numeroPresupuesto(datos.numero)} ${datos.comercio.nombre}`.replace(/[\\/:*?"<>|]/g, " "));
      setEstado("listo");
    } catch {
      setEstado("error");
    }
  }
  return (
    <>
      <button type="button" onClick={guardar} disabled={estado === "armando"} className={className}>
        {estado === "armando" ? "Armando…" : "Guardar PDF"}
      </button>
      {estado === "error" ? (
        <p role="alert" className="order-last w-full rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm text-[#a61e1e]">
          No pudimos armar el PDF. Probá de nuevo.
        </p>
      ) : null}
    </>
  );
}
