"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { useListo } from "@/components/use-listo";
import { plata } from "@/lib/formato";
import { supabaseNavegador } from "@/lib/supabase/navegador";
import { crearOferta, type EstadoOferta } from "./acciones";
import { achicar } from "./subir-foto";
import { SelectorProductos } from "./selector-productos";
import { ElegirProducto } from "@/components/elegir-producto";
import { CamposPromo } from "./campos-promo";

type Producto = { id: number; nombre: string; precio: number | null };

// Cargar una oferta: un producto rebajado (precio de oferta) o un aviso libre
// (título e imagen), con fecha de fin.
export function FormOferta({
  comercioId,
  productos,
  hoy,
  maximo,
  inicial,
}: {
  comercioId: number;
  productos: Producto[];
  hoy: string;
  maximo: string;
  inicial?: { producto: number | null; hasta: string | null };
}) {
  const [estado, accion, enviando] = useActionState<EstadoOferta, FormData>(crearOferta, {});
  const listo = useListo();
  // Programada: empieza más adelante.
  const [desde, setDesde] = useState(hoy);
  const campoHasta = useRef<HTMLInputElement>(null);
  const [tipo, setTipo] = useState<"producto" | "aviso">("producto");
  const [productoId, setProductoId] = useState(inicial?.producto && productos.some((p) => p.id === inicial.producto) ? String(inicial.producto) : "");
  const [imagen, setImagen] = useState("");
  const [subiendo, setSubiendo] = useState(false);
  const entrada = useRef<HTMLInputElement>(null);
  const elegido = productos.find((p) => String(p.id) === productoId);
  // Rebajar por porcentaje (lo más común) o poniendo el precio final.
  const [rebaja, setRebaja] = useState<"porcentaje" | "precio">("porcentaje");
  const [pct, setPct] = useState("20");
  // Después de publicar, el formulario vuelve a quedar vacío para cargar otra.
  const [okPrevio, setOkPrevio] = useState(estado.ok);
  if (estado.ok !== okPrevio) {
    setOkPrevio(estado.ok);
    setProductoId("");
    setPct("20");
    setImagen("");
    setDesde(hoy);
  }
  // Un error deja de mostrarse en cuanto se cambia lo que lo causó.
  const [errorVisto, setErrorVisto] = useState<EstadoOferta | null>(null);
  const error = errorVisto === estado ? undefined : estado.error;
  const nPct = Number(pct);
  const precioPorPct =
    elegido?.precio != null && nPct >= 1 && nPct <= 90 ? Math.max(1, Math.min(Math.round(elegido.precio * (1 - nPct / 100)), Math.floor(elegido.precio - 0.01))) : null;
  const enUnaSemana = new Date(new Date(`${hoy}T12:00:00`).getTime() + 7 * 86_400_000).toISOString().slice(0, 10);

  // Si viene con fecha (lo que vence), la oferta dura hasta ese día, dentro de lo permitido.
  const pedida = inicial?.hasta && /^\d{4}-\d{2}-\d{2}$/.test(inicial.hasta) ? inicial.hasta : null;
  const hastaInicial = pedida && estado.ok === undefined ? (pedida < hoy ? hoy : pedida > maximo ? maximo : pedida) : enUnaSemana;

  async function subir(archivo: File) {
    setSubiendo(true);
    try {
      const foto = await achicar(archivo);
      const ruta = `${comercioId}/oferta-${Date.now()}.jpg`;
      const supabase = supabaseNavegador();
      const { error } = await supabase.storage.from("productos").upload(ruta, foto, { contentType: "image/jpeg" });
      if (error) throw error;
      setImagen(supabase.storage.from("productos").getPublicUrl(ruta).data.publicUrl);
    } catch (e) {
      console.error("[ofertas]", e);
      alert("No se pudo subir la imagen. Probá con otra.");
    } finally {
      setSubiendo(false);
    }
  }

  return (
    <form
      key={estado.ok ?? "nueva"}
      onSubmit={(e) => {
        e.preventDefault();
        const datos = new FormData(e.currentTarget);
        startTransition(() => accion(datos));
      }}
      className="mt-4 space-y-3"
    >
      <input type="hidden" name="comercio" value={comercioId} />
      <input type="hidden" name="tipo" value={tipo} />
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tipo de oferta">
        {(
          [
            ["producto", "Producto rebajado"],
            ["aviso", "Aviso libre (texto e imagen)"],
          ] as const
        ).map(([t, texto]) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={tipo === t}
            onClick={() => setTipo(t)}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${tipo === t ? "text-(--t-acento) underline decoration-2 underline-offset-8" : "text-(--t-suave) hover:text-(--t-acento) active:text-(--t-acento)"}`}
          >
            {texto}
          </button>
        ))}
      </div>

      {tipo === "producto" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="block text-xs">
            Producto
            {/* Se escribe el nombre, la marca o el código (con corrector) en vez de buscarlo en una lista. */}
            <ElegirProducto productos={productos} valor={productoId ? Number(productoId) : null} alElegir={(id) => {
                setProductoId(id ? String(id) : "");
                setErrorVisto(estado);
              }}
            />
            <input type="hidden" name="producto" value={productoId} />
            {elegido?.precio != null ? <p className="mt-1 text-(--t-tenue)">Precio normal: {plata(elegido.precio)}</p> : null}
          </div>
          <div className="text-xs">
            <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Cómo rebajarlo">
              {(
                [
                  ["porcentaje", "% de descuento"],
                  ["precio", "Precio final"],
                ] as const
              ).map(([m, t]) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={rebaja === m}
                  onClick={() => setRebaja(m)}
                  className={`rounded-lg px-2.5 py-1 font-semibold transition ${rebaja === m ? "bg-naranja/25 text-(--t-texto)" : "text-(--t-suave) hover:bg-(--t-capa-2)"}`}
                >
                  {t}
                </button>
              ))}
            </div>
            {rebaja === "porcentaje" ? (
              <>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {[10, 15, 20, 25, 30, 50].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setPct(String(n))}
                      className={`rounded-lg border px-2.5 py-1.5 font-semibold ${pct === String(n) ? "border-naranja-vivo bg-naranja/25" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
                    >
                      {n}%
                    </button>
                  ))}
                  <label className="flex items-center gap-1">
                    <input
                      value={pct}
                      onChange={(e) => setPct(e.target.value.replace(/\D/g, "").slice(0, 2))}
                      inputMode="numeric"
                      aria-label="Otro porcentaje"
                      className="campo w-16 px-2 py-1.5 text-center"
                    />
                    %
                  </label>
                </div>
                {/* El precio de oferta sale del porcentaje (redondeado a pesos). */}
                <input type="hidden" name="precio" value={precioPorPct ?? ""} />
                <p className="mt-1 text-(--t-tenue)">
                  {!elegido
                    ? "Elegí el producto para ver cómo queda."
                    : elegido.precio == null
                      ? "Este producto no tiene precio: cargale uno o usá “Precio final”."
                      : precioPorPct
                        ? `Queda en ${plata(precioPorPct)} (antes ${plata(elegido.precio)}).`
                        : "Poné un porcentaje entre 1 y 90."}
                </p>
              </>
            ) : (
              <label className="mt-1 block">
                <span className="sr-only">Precio de oferta</span>
                <input name="precio" type="number" min="1" step="0.01" max={elegido?.precio != null ? elegido.precio - 0.01 : undefined} required placeholder="Precio con la rebaja" className="campo" />
                {elegido?.precio != null ? <span className="mt-1 block text-(--t-tenue)">Precio normal: {plata(elegido.precio)}</span> : null}
              </label>
            )}
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs">
            Título
            <input name="titulo" minLength={3} maxLength={80} required className="campo mt-1" placeholder="2x1 en tornillos este finde" />
          </label>
          <div className="text-xs">
            Imagen (opcional)
            <input type="hidden" name="imagen" value={imagen} />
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
            <div className="mt-1 flex items-center gap-2">
              <button type="button" onClick={() => entrada.current?.click()} disabled={subiendo} className="rounded-xl bg-(--t-capa-2) px-4 py-2.5 text-sm hover:bg-(--t-capa-2)">
                {subiendo ? "Subiendo…" : imagen ? "Cambiar imagen" : "Subir imagen"}
              </button>
              {imagen ? <span className="text-(--t-suave)">✓ Imagen lista</span> : null}
            </div>
          </div>
          <div className="sm:col-span-2">
            <SelectorProductos productos={productos} />
            <p className="mt-1 text-(--t-tenue)">Al tocar la oferta, los vecinos ven estos productos para reservar.</p>
          </div>
          <div className="sm:col-span-2">
            <CamposPromo />
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <label className="block w-full text-xs sm:w-60">
          Empieza el
          <input
            name="desde"
            type="date"
            min={hoy}
            max={maximo}
            defaultValue={hoy}
            onChange={(e) => {
              const v = e.target.value;
              setDesde(v || hoy);
              // Si empieza después de lo elegido para terminar, se corre también el final.
              const fin = campoHasta.current;
              if (fin && v && fin.value < v && v <= maximo) {
                const semana = new Date(new Date(`${v}T12:00:00Z`).getTime() + 7 * 86_400_000).toISOString().slice(0, 10);
                fin.value = semana > maximo ? maximo : semana;
              }
            }}
            required
            className="campo mt-1"
          />
        </label>
        <label className="block w-full text-xs sm:w-60">
          Vale hasta el
          <input ref={campoHasta} name="hasta" type="date" min={desde} max={maximo} defaultValue={hastaInicial} required className="campo mt-1" />
        </label>
      </div>
      {desde > hoy ? <p className="text-xs text-(--t-suave)">Hasta ese día solo la ves vos. Después empieza sola y a las 9 de la mañana les avisa a quienes te siguen.</p> : null}

      {error ? (
        <p role="alert" className="text-sm font-semibold text-(--t-acento)">
          {error}
        </p>
      ) : estado.ok ? (
        <p role="status" className="text-sm">
          {estado.programada ? "¡Listo! La oferta quedó programada: empieza sola el día que elegiste." : "¡Listo! La oferta ya se ve en la portada y en “Ofertas”."}
        </p>
      ) : null}
      <button type="submit" disabled={!listo || enviando || subiendo} className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
        {enviando ? "Publicando…" : desde > hoy ? "Programar oferta" : "Publicar oferta"}
      </button>
    </form>
  );
}
