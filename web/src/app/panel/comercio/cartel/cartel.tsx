"use client";

import Link from "next/link";
import { useState } from "react";
import { BotonImprimir } from "@/app/panel/comprobante/[numero]/imprimir";
import { guardarArchivo } from "@/lib/panel/guardar-pdf";

const BOTON = "rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5 disabled:opacity-60";

export function Cartel({ id, nombre, sinLogo }: { id: number; nombre: string; sinLogo: boolean }) {
  const [estado, setEstado] = useState<"guardando" | "error" | null>(null);
  const imagen = `/vista/cartel/${id}`;

  async function guardar() {
    setEstado("guardando");
    try {
      const r = await fetch(imagen);
      if (!r.ok) throw new Error();
      await guardarArchivo(new File([await r.arrayBuffer()], `Cartel ${nombre.replace(/[\\/:*?"<>|]/g, " ").trim()}.png`, { type: "image/png" }));
      setEstado(null);
    } catch {
      setEstado("error");
    }
  }

  return (
    <>
      <style>{"@page { size: A4 portrait; margin: 0; }"}</style>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonImprimir conPDF />
        <button type="button" onClick={guardar} disabled={estado === "guardando"} className={BOTON}>
          {estado === "guardando" ? "Guardando…" : "Guardar la imagen"}
        </button>
        {estado === "error" ? (
          <p role="alert" className="w-full rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm text-[#a61e1e]">
            No pudimos guardar el cartel. Probá de nuevo.
          </p>
        ) : null}
      </div>
      {sinLogo ? (
        <p className="mb-4 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm text-marino print:hidden">
          Todavía no subiste tu logo: salen tus iniciales.{" "}
          <Link href="/panel/comercio" className="font-semibold underline">
            Subirlo en Mi comercio
          </Link>
        </p>
      ) : null}
      {/* La hoja entera es una imagen: se ve igual en pantalla, impresa o mandada por WhatsApp. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={imagen}
        alt={`Cartel de ${nombre} con un código QR que abre su página en VeciRed`}
        width={1240}
        height={1754}
        className="h-auto w-full max-w-md rounded-xl border border-marino/20 bg-white print:h-[296mm] print:w-[210mm] print:max-w-none print:rounded-none print:border-0 print:object-contain"
      />
    </>
  );
}
