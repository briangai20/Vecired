"use client";

import { useEffect, useRef, useState } from "react";
import { prepararImagen } from "@/lib/imagen";
import { supabaseNavegador } from "@/lib/supabase/navegador";
import { agregarFotoExtra, guardarFoto, quitarFotoExtra } from "./acciones";

// Achica la foto a 1200 px de lado y la pasa a JPEG (con fondo blanco si
// era un PNG transparente), para que suba rápido con datos móviles y no ocupe
// espacio de más.
export const achicar = (archivo: File): Promise<Blob> => prepararImagen(archivo, 1200);

// Achica, sube a Storage y guarda la foto del producto.
export async function subirFotoProducto(archivo: File, productoId: number, comercioId: number, refrescar = true) {
  const foto = await achicar(archivo);
  const ruta = `${comercioId}/${productoId}-${Date.now()}.jpg`;
  const supabase = supabaseNavegador();
  const { error } = await supabase.storage.from("productos").upload(ruta, foto, { contentType: "image/jpeg" });
  if (error) throw error;
  const { data } = supabase.storage.from("productos").getPublicUrl(ruta);
  await guardarFoto(productoId, data.publicUrl, refrescar);
}

export function SubirFoto({ productoId, comercioId, tieneFoto }: { productoId: number; comercioId: number; tieneFoto: boolean }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<"" | "subiendo" | "error">("");

  async function subir(archivo: File) {
    setEstado("subiendo");
    try {
      await subirFotoProducto(archivo, productoId, comercioId);
      setEstado("");
    } catch (e) {
      console.error("[fotos]", e);
      setEstado("error");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) subir(archivo);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={estado === "subiendo"}
        onClick={() => entrada.current?.click()}
        className="rounded-lg border border-(--t-borde-fuerte) px-3 py-1.5 hover:bg-(--t-capa-2) disabled:opacity-50"
      >
        {estado === "subiendo" ? "Subiendo foto…" : tieneFoto ? "Cambiar foto" : "Agregar foto"}
      </button>
      {estado === "error" ? <span className="text-(--t-mal)">No se pudo subir. Probá con otra foto.</span> : null}
    </div>
  );
}

// Foto para un producto que todavía no existe (formulario de alta): se sube
// apenas se elige y el formulario manda su dirección en "foto_url".
export function FotoNuevoProducto({ comercioId }: { comercioId: number }) {
  const entrada = useRef<HTMLInputElement>(null);
  const contenedor = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState("");
  const [estado, setEstado] = useState<"" | "subiendo" | "error">("");

  // Al agregar el producto el formulario se vacía: la foto también.
  useEffect(() => {
    const form = contenedor.current?.closest("form");
    const limpiar = () => {
      setUrl("");
      setEstado("");
    };
    form?.addEventListener("reset", limpiar);
    return () => form?.removeEventListener("reset", limpiar);
  }, []);

  async function subir(archivo: File) {
    setEstado("subiendo");
    try {
      const foto = await achicar(archivo);
      const ruta = `${comercioId}/nuevo-${Date.now()}.jpg`;
      const supabase = supabaseNavegador();
      const { error } = await supabase.storage.from("productos").upload(ruta, foto, { contentType: "image/jpeg" });
      if (error) throw error;
      setUrl(supabase.storage.from("productos").getPublicUrl(ruta).data.publicUrl);
      setEstado("");
    } catch (e) {
      console.error("[fotos]", e);
      setEstado("error");
    }
  }

  return (
    <div ref={contenedor} className="flex items-center gap-3 text-xs">
      <input type="hidden" name="foto_url" value={url} />
      <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-(--t-borde) bg-(--t-hundido) text-(--t-tenue)">
        {/* eslint-disable-next-line @next/next/no-img-element -- vista previa de la foto recién subida */}
        {url ? <img src={url} alt="" className="h-full w-full bg-white object-contain" /> : "Foto"}
      </div>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const archivo = e.target.files?.[0];
          if (archivo) subir(archivo);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={estado === "subiendo"}
        onClick={() => entrada.current?.click()}
        className="rounded-lg border border-(--t-borde-fuerte) px-3 py-1.5 hover:bg-(--t-capa-2) disabled:opacity-50"
      >
        {estado === "subiendo" ? "Subiendo foto…" : url ? "Cambiar foto" : "Agregar foto"}
      </button>
      {url ? (
        <button type="button" onClick={() => setUrl("")} className="rounded-lg border border-(--t-borde) px-3 py-1.5 hover:bg-(--t-capa-2)">
          Quitar
        </button>
      ) : null}
      {estado === "error" ? <span className="text-(--t-mal)">No se pudo subir. Probá con otra foto.</span> : null}
    </div>
  );
}

// Fotos extra de un producto (hasta 5, además de la principal), para la galería.
export function FotosExtra({ productoId, comercioId, fotos }: { productoId: number; comercioId: number; fotos: string[] }) {
  const entrada = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<"" | "subiendo" | "error">("");

  async function subir(archivos: File[]) {
    setEstado("subiendo");
    try {
      const supabase = supabaseNavegador();
      for (const archivo of archivos.slice(0, 5 - fotos.length)) {
        const foto = await achicar(archivo);
        const ruta = `${comercioId}/${productoId}-extra-${Date.now()}.jpg`;
        const { error } = await supabase.storage.from("productos").upload(ruta, foto, { contentType: "image/jpeg" });
        if (error) throw error;
        await agregarFotoExtra(productoId, supabase.storage.from("productos").getPublicUrl(ruta).data.publicUrl);
      }
      setEstado("");
    } catch (e) {
      console.error("[fotos]", e);
      setEstado("error");
    }
  }

  return (
    <details className="mt-2 text-xs">
      <summary className="cursor-pointer text-(--t-suave)">Más fotos ({fotos.length} de 5)</summary>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {fotos.map((f) => (
          <div key={f} className="relative h-14 w-14 overflow-hidden rounded-xl border border-(--t-borde)">
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura en el panel */}
            <img src={f} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => quitarFotoExtra(productoId, f)}
              aria-label="Quitar esta foto"
              className="absolute top-0.5 right-0.5 grid h-5 w-5 place-items-center rounded-full bg-marino/90 text-[11px] text-white"
            >
              ✕
            </button>
          </div>
        ))}
        {fotos.length < 5 ? (
          <>
            <input
              ref={entrada}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const lista = [...(e.target.files ?? [])];
                if (lista.length) subir(lista);
                e.target.value = "";
              }}
            />
            <button
              type="button"
              disabled={estado === "subiendo"}
              onClick={() => entrada.current?.click()}
              className="grid h-14 w-14 place-items-center rounded-xl border border-dashed border-(--t-borde-fuerte) hover:bg-(--t-capa-2) disabled:opacity-50"
            >
              {estado === "subiendo" ? "…" : "+ Foto"}
            </button>
          </>
        ) : null}
      </div>
      {estado === "error" ? <p className="mt-1 text-(--t-mal)">No se pudo subir. Probá con otra foto.</p> : null}
    </details>
  );
}
