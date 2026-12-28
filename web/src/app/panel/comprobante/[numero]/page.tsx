import type { Metadata } from "next";
import { BotonPDF } from "@/components/panel/boton-pdf";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Bloqueado } from "@/components/panel/partes";
import { plataExacta } from "@/lib/formato";
import { nombrePago, partesPago } from "@/lib/panel/pagos";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { quedanPorDevolver, textoDevolucion } from "@/lib/panel/devoluciones";
import { nombreMedio } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { configARCA } from "@/lib/arca/api";
import { numeroFactura } from "@/lib/arca/piezas";
import { esFactura, esNotaCredito } from "@/lib/arca/tipos";
import { Devolver } from "./devolver";
import { FacturaDeVenta } from "./facturar";
import { BotonImprimir, BotonTicket } from "./imprimir";
import type { DatosTicket } from "@/lib/panel/ticket";
import { cantidadDe, porUnidad, sumarCantidades, textoCantidad, vaSuelto } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Comprobante" };

// Comprobante de una venta del mostrador, para imprimir o guardar en PDF.
// No es factura: lo dice abajo. Abajo del ticket, las devoluciones de esa
// venta y (a quien puede) el formulario para devolver productos.
export default async function PaginaComprobante({ params, searchParams }: { params: Promise<{ numero: string }>; searchParams: Promise<{ imprimir?: string; devolver?: string; cambiar?: string; facturar?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "mostrador")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const [{ numero: numTxt }, { imprimir, devolver, cambiar, facturar }] = await Promise.all([params, searchParams]);
  const numero = Number(numTxt);
  if (!Number.isInteger(numero) || numero < 1) notFound();
  const supabase = await supabaseServidor();
  const { data: v } = await supabase
    .from("ventas")
    .select("id, numero, total, descuento, absorbido, medio_pago, medio2, monto2, creada_en, anulada_en, cliente:clientes(nombre, telefono), venta_items(id, producto_id, nombre, cantidad, unidad, precio_unitario, descuento, promo), devoluciones(id, total, medio_pago, motivo, creada_en, mp_estado, venta_cambio, devolucion_items(id, venta_item_id, nombre, cantidad, unidad, precio_unitario, al_stock))")
    .eq("comercio_id", a.comercio.id)
    .eq("numero", numero)
    .maybeSingle();
  if (!v) notFound();
  const [{ data: facturas }, { data: datosARCA }, { data: cobrosMP }, { data: cambioDe }] = await Promise.all([
    supabase.from("facturas").select("id, tipo, punto_venta, numero, estado, total, error, devolucion_id, creada_en").eq("venta_id", v.id).order("id"),
    supabase.from("arca_datos").select("probada_en, entorno, condicion").eq("comercio_id", a.comercio.id).maybeSingle(),
    supabase.from("mp_cobros").select("id").eq("venta_id", v.id).eq("estado", "pagado").limit(1),
    // Si esta venta es el cambio de otra: qué trajo y cuánto valía.
    supabase.from("devoluciones").select("total, venta:ventas(numero), devolucion_items(id, nombre, cantidad, unidad)").eq("comercio_id", a.comercio.id).eq("venta_cambio", v.id).maybeSingle(),
  ]);
  const conf = configARCA();
  // Lo devuelto antes de facturar ya no entró en la factura: no lleva nota de crédito.
  const facturada = facturas?.find((f) => esFactura(f.tipo) && f.estado !== "rechazada");
  const arcaLista = !!conf && !!datosARCA?.probada_en && datosARCA.entorno === conf.entorno;
  const c = a.comercio;
  const fecha = new Date(v.creada_en).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const items = [...(v.venta_items ?? [])].sort((x, y) => x.id - y.id);
  const devoluciones = [...(v.devoluciones ?? [])].sort((x, y) => x.id - y.id);
  const devuelto = devoluciones.reduce((t, d) => t + Number(d.total), 0);
  const quedan = quedanPorDevolver(items, devoluciones.flatMap((d) => d.devolucion_items));
  const absorbido = Number(v.absorbido ?? 0); // redondeo en efectivo o falta de cambio: no se cobró
  const puedeDevolver = !v.anulada_en && [...quedan.values()].some((n) => n > 0);
  const cambio = cambioDe?.venta ? { numero: cambioDe.venta.numero, entrego: Number(cambioDe.total) } : null;
  const diferencia = cambio ? Math.round((Number(v.total) - absorbido - cambio.entrego) * 100) / 100 : 0;
  const fechaCorta = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const ticket: DatosTicket = {
    comercio: c.nombre,
    direccion: c.direccion,
    whatsapp: c.whatsapp,
    numero: v.numero,
    fecha: fecha.replace(",", ""),
    items: items.map((i) => ({ nombre: i.nombre, cantidad: i.cantidad, unidad: i.unidad, precio: Number(i.descuento) ? undefined : Number(i.precio_unitario), importe: Number(i.precio_unitario) * i.cantidad, descuento: Number(i.descuento ?? 0), promo: i.promo })),
    total: Number(v.total),
    descuento: Number(v.descuento ?? 0),
    absorbido,
    medio: nombreMedio(v.medio_pago),
    pagos: v.medio2 ? partesPago(v) : undefined,
    cliente: v.cliente?.nombre ?? null,
    devuelto,
    cambio,
    anulada: !!v.anulada_en,
  };

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        {usa(a, "ticket") ? (
          <BotonTicket ticket={ticket} />
        ) : null}
        <BotonImprimir auto={imprimir === "1"} conPDF />
        <BotonPDF ticket={ticket} nombre={`Comprobante ${String(v.numero).padStart(5, "0")}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Guardar PDF
        </BotonPDF>
        {facturas?.find((f) => esFactura(f.tipo) && f.estado === "emitida") ? (
          <Link href={`/panel/factura/${facturas.find((f) => esFactura(f.tipo) && f.estado === "emitida")!.id}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Ver la factura
          </Link>
        ) : null}
        <Link href="/panel/mostrador" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Volver al mostrador
        </Link>
      </div>

      <article className="caja hoja p-5 text-sm text-marino">
        <header className="border-b border-dashed border-marino/30 pb-3 text-center">
          <h1 className="text-lg font-black">{c.nombre}</h1>
          {c.direccion ? <p className="text-xs">{c.direccion}</p> : null}
          {c.whatsapp ? <p className="text-xs">WhatsApp {c.whatsapp}</p> : null}
        </header>

        <div className="flex justify-between border-b border-dashed border-marino/30 py-2 text-xs">
          <span>
            Comprobante N.º <b>{String(v.numero).padStart(5, "0")}</b>
          </span>
          <span>{fecha}</span>
        </div>
        {v.anulada_en ? <p className="mt-2 rounded-lg border-2 border-[#c92a2a] py-1 text-center text-sm font-black tracking-widest text-[#c92a2a]">VENTA ANULADA</p> : null}

        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-marino/60">
              <th className="pb-1 font-normal">Cant.</th>
              <th className="pb-1 font-normal">Producto</th>
              <th className="pb-1 text-right font-normal">Importe</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="py-0.5 pr-2 whitespace-nowrap">{textoCantidad(i.cantidad, i.unidad)}</td>
                <td className="py-0.5 pr-2">
                  {i.nombre}
                  {(() => {
                    // Con promo: el precio de lista por unidad y lo que se descontó.
                    const desc = Number(i.descuento ?? 0);
                    const neto = Math.round(Number(i.precio_unitario) * i.cantidad * 100) / 100;
                    const lista = (neto + desc) / i.cantidad;
                    return (
                      <>
                        {vaSuelto(i.unidad) ? (
                          <span className="block text-marino/55">
                            {plataExacta(desc ? Math.round(lista) : Number(i.precio_unitario))}
                            {porUnidad(i.unidad)}
                          </span>
                        ) : i.cantidad > 1 ? <span className="block text-marino/55">{plataExacta(desc ? lista : Number(i.precio_unitario))} c/u</span> : null}
                        {desc ? (
                          <span className="block text-marino/70">
                            {i.promo ?? "Promo"}: −{plataExacta(desc)}
                          </span>
                        ) : null}
                      </>
                    );
                  })()}
                </td>
                <td className="py-0.5 text-right whitespace-nowrap">{plataExacta(Math.round(Number(i.precio_unitario) * i.cantidad * 100) / 100)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-2 border-t border-dashed border-marino/30 pt-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs">
              {sumarCantidades(items)}
            </span>
            <span className="text-lg font-black">Total {plataExacta(Number(v.total))}</span>
          </div>
          {Number(v.descuento) > 0 ? <p className="text-right text-xs">Ahorró {plataExacta(Number(v.descuento))} con promos</p> : null}
          {cambio ? (
            <div className="mt-1 rounded-lg bg-marino/5 px-2.5 py-1.5 text-xs">
              <p className="font-bold">
                Cambio de la venta{" "}
                <Link href={`/panel/comprobante/${cambio.numero}`} className="underline">
                  N.º {String(cambio.numero).padStart(5, "0")}
                </Link>
              </p>
              <div className="flex justify-between gap-2">
                <span>Entregó {(cambioDe?.devolucion_items ?? []).map((i) => cantidadDe(i.cantidad, i.unidad, i.nombre)).join(", ")}</span>
                <span className="whitespace-nowrap">−{plataExacta(cambio.entrego)}</span>
              </div>
              {absorbido ? <p className="text-right">Redondeo a favor: −{plataExacta(absorbido)}</p> : null}
              <p className="text-right font-bold">{diferencia > 0 ? `Pagó la diferencia: ${plataExacta(diferencia)}` : diferencia < 0 ? `Se le devolvió: ${plataExacta(-diferencia)}` : "Sin diferencia"}</p>
            </div>
          ) : absorbido ? (
            <p className="text-right text-xs">
              Redondeo a favor: −{plataExacta(absorbido)} · <b>Pagó {plataExacta(Number(v.total) - absorbido)}</b>
            </p>
          ) : null}
          <p className="mt-1 text-xs">
            {cambio ? (diferencia ? `Diferencia: ${nombrePago(v)}` : "No se movió plata") : `Pago: ${nombrePago(v)}`}
            {v.cliente ? ` · Cliente: ${v.cliente.nombre}` : ""}
          </p>
        </div>

        {devoluciones.length ? (
          <div className="mt-3 border-t border-dashed border-marino/30 pt-2">
            <p className="text-center text-xs font-black tracking-widest text-[#c92a2a]">DEVOLUCIONES</p>
            {devoluciones.map((d) => (
              <div key={d.id} className="mt-1.5 text-xs">
                <p className="text-marino/60">
                  {fechaCorta(d.creada_en)} · {d.venta_cambio ? "cambio por otro producto" : d.medio_pago === "cuenta" ? "a la cuenta del cliente" : d.mp_estado === "devuelta" ? "por Mercado Pago" : d.mp_estado === "pendiente" ? "por Mercado Pago (falta que salga la plata)" : d.mp_estado === "aparte" ? "por otro medio" : `en ${nombreMedio(d.medio_pago).toLowerCase()}`}
                </p>
                {d.devolucion_items.map((i) => (
                  <div key={i.id} className="flex justify-between gap-2">
                    <span>
                      −{textoCantidad(i.cantidad, i.unidad)} {i.nombre}
                      {i.al_stock ? null : <span className="text-marino/55"> (no vuelve al stock)</span>}
                    </span>
                    <span className="whitespace-nowrap">−{plataExacta(Number(i.precio_unitario) * i.cantidad)}</span>
                  </div>
                ))}
                {d.motivo ? <p className="text-marino/60">{d.venta_cambio ? "" : "Motivo: "}{d.motivo}</p> : null}
                {d.venta_cambio ? null : <BotonWhatsapp telefono={v.cliente?.telefono} texto={textoDevolucion({
                      comercio: c.nombre,
                      numero: v.numero,
                      fecha: new Date(d.creada_en).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric" }),
                      medio: d.medio_pago,
                      mp: d.mp_estado,
                      nombreMedio: nombreMedio(d.medio_pago),
                      items: d.devolucion_items,
                      total: d.total,
                      motivo: d.motivo,
                    })} className="mt-1 inline-block rounded-lg bg-[#25d366] px-2.5 py-1 text-[11px] font-semibold text-white print:hidden">
                  {v.cliente?.telefono ? `Mandársela a ${v.cliente.nombre.split(" ")[0]} por WhatsApp` : "Mandar por WhatsApp"}
                </BotonWhatsapp>}
              </div>
            ))}
            <div className="mt-2 flex items-baseline justify-between border-t border-dashed border-marino/30 pt-2">
              <span className="text-xs">Devuelto {plataExacta(devuelto)}</span>
              <span className="text-base font-black">Queda {plataExacta(Math.max(0, Number(v.total) - absorbido - devuelto))}</span>
            </div>
          </div>
        ) : null}

        <footer className="mt-4 border-t border-dashed border-marino/30 pt-2 text-center text-[11px] text-marino/60">
          <p>¡Gracias por tu compra!</p>
          <p>Comprobante no válido como factura.</p>
        </footer>
      </article>

      {conf ? (
        <div className="mt-4 print:hidden">
          <FacturaDeVenta
            de={{ venta: v.id }}
            emisor={datosARCA?.condicion ?? "monotributo"}
            lista={arcaLista}
            facturas={(facturas ?? []).map((f) => ({ id: f.id, tipo: f.tipo, numero: f.numero ? numeroFactura(f.punto_venta, f.numero) : null, estado: f.estado, total: Number(f.total), error: f.error, devolucion_id: f.devolucion_id }))}
            devolucionesSinNota={devoluciones.filter((d) => (!facturada || new Date(d.creada_en) >= new Date(facturada.creada_en)) && !(facturas ?? []).some((f) => esNotaCredito(f.tipo) && f.devolucion_id === d.id && f.estado !== "rechazada")).map((d) => ({ id: d.id, total: Number(d.total) }))}
            anulada={!!v.anulada_en}
            quedaPorFacturar={[...quedan.values()].some((n) => n > 0) ? Math.round((Number(v.total) - devuelto) * 100) / 100 : 0}
            cliente={v.cliente?.nombre ?? null}
            abierto={facturar === "1"}
          />
        </div>
      ) : null}

      {puedeDevolver ? (
        <div className="mt-4 print:hidden">
          <Devolver
            venta={{ id: v.id, medio_pago: v.medio_pago, cliente: v.cliente?.nombre ?? null, cobrado: Math.max(0, Number(v.total) - absorbido - devuelto), mp: !!cobrosMP?.length }}
            items={items.map((i) => ({ id: i.id, nombre: i.nombre, cantidad: i.cantidad, unidad: i.unidad, quedan: quedan.get(i.id) ?? 0, precio_unitario: Number(i.precio_unitario), producto: i.producto_id != null }))}
            conCambios={usa(a, "cambios")}
            cambiando={cambiar === "1"}
            redondeo={a.redondeo}
            abierto={devolver === "1" || (cambiar === "1" && usa(a, "cambios"))}
          />
        </div>
      ) : null}
    </div>
  );
}
