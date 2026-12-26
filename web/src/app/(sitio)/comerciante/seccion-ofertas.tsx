import { connection } from "next/server";
import { BotonEnviar } from "@/components/boton-enviar";
import { fechaAR, plata } from "@/lib/formato";
import { descuento, diaCorto, hastaCorto } from "@/lib/ofertas";
import { estadoOferta } from "@/lib/ofertas-fechas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { borrarOferta, productosDeOferta } from "./acciones";
import { CamposPromo } from "./campos-promo";
import { FormOferta } from "./form-oferta";
import { SelectorProductos } from "./selector-productos";

// Ofertas del comercio: cargar una nueva y ver, cambiar o borrar las suyas. La usan los dos paneles.
// inicial: viene de otra pantalla (p. ej. Vencimientos) con el producto ya elegido y hasta cuándo.
export async function SeccionOfertas({
  comercio,
  conTitulo = true,
  inicial,
}: {
  comercio: { id: number };
  conTitulo?: boolean;
  inicial?: { producto: number | null; hasta: string | null };
}) {
  await connection(); // usa la fecha de hoy: siempre en el momento del pedido
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: productos }, { data: misOfertas }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, precio, activo").eq("comercio_id", comercio.id).order("nombre").order("id").range(d, h)),
    supabase
      .from("ofertas")
      .select("id, desde, hasta, titulo, imagen_url, precio_oferta, promo, lleva, paga, porcentaje, producto:productos!ofertas_producto_id_fkey(id, nombre, precio), oferta_productos(producto_id)")
      .eq("comercio_id", comercio.id)
      .order("hasta", { ascending: false })
      .limit(50),
  ]);
  return (
    <>
        {conTitulo ? <h2 className="titulo-seccion">🔥 Ofertas</h2> : null}
        <p className="info mt-2 text-sm">
          Aparecen arriba de todo en la portada (van pasando solas) y en la sección Ofertas. Si es un producto rebajado, la reserva se hace al precio de
          oferta mientras esté vigente. Podés tener hasta 10 a la vez, de hasta 60 días.
        </p>
        <FormOferta
          comercioId={comercio.id}
          productos={(productos ?? []).filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio }))}
          hoy={fechaAR(ahora)}
          maximo={fechaAR(ahora, 60)}
          inicial={inicial}
        />
        <h3 className="mt-6 text-sm font-semibold">Tus ofertas</h3>
        {misOfertas?.length ? (
          <ul className="mt-2 divide-y divide-(--t-borde)">
            {misOfertas.map((o) => {
              const estado = estadoOferta(o, fechaAR(ahora));
              const vencida = estado === "vencida";
              const menos = o.producto ? descuento(o.producto.precio, o.precio_oferta) : null;
              return (
                <li key={o.id} className={`flex flex-wrap items-center justify-between gap-3 py-3 text-sm ${vencida ? "opacity-60" : ""}`}>
                  <div className="min-w-0">
                    <p className="font-semibold break-words">
                      {o.producto ? o.producto.nombre : o.titulo}
                      {menos ? <span className="ml-2 rounded-full bg-naranja px-2 py-0.5 text-[11px] font-black">-{menos}%</span> : null}
                    </p>
                    <p className="text-xs text-(--t-suave)">
                      {o.producto ? `${plata(o.precio_oferta)} (normal ${plata(o.producto.precio)}) · ` : "Aviso libre · "}
                      {vencida ? "Vencida" : estado === "programada" ? <b className="text-(--t-acento)">⏳ Empieza el {diaCorto(o.desde!)}, {hastaCorto(o.hasta)}</b> : hastaCorto(o.hasta)}
                      {!o.producto ? ` · ${o.oferta_productos.length} ${o.oferta_productos.length === 1 ? "producto" : "productos"}` : ""}
                    </p>
                    {!o.producto && !vencida ? (
                      <details className="mt-2" open={!o.oferta_productos.length}>
                        <summary className="cursor-pointer text-xs font-semibold text-(--t-acento)">
                          {o.oferta_productos.length ? "Cambiar los productos y la promo" : "Elegí los productos y la promo"}
                        </summary>
                        <form action={productosDeOferta} className="mt-2 space-y-2">
                          <input type="hidden" name="oferta" value={o.id} />
                          <SelectorProductos
                            productos={(productos ?? []).filter((p) => p.activo).map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio }))}
                            elegidos={o.oferta_productos.map((x) => x.producto_id)}
                          />
                          <CamposPromo inicial={{ promo: o.promo, lleva: o.lleva, paga: o.paga, porcentaje: o.porcentaje }} />
                          <BotonEnviar enviando="Guardando…" className="boton rounded-xl px-4 py-2 text-xs font-semibold">
                            Guardar
                          </BotonEnviar>
                        </form>
                      </details>
                    ) : null}
                  </div>
                  <form action={borrarOferta}>
                    <input type="hidden" name="oferta" value={o.id} />
                    <BotonEnviar enviando="Borrando…" className="rounded-lg px-3 py-1.5 text-xs font-medium text-(--t-suave) transition hover:bg-(--t-capa-2) active:bg-naranja/70">
                      Borrar
                    </BotonEnviar>
                  </form>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-(--t-suave)">Todavía no cargaste ofertas.</p>
        )}
    </>
  );
}
