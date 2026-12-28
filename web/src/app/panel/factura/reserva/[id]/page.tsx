import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { FacturaDeVenta } from "@/app/panel/comprobante/[numero]/facturar";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { configARCA } from "@/lib/arca/api";
import { numeroFactura } from "@/lib/arca/piezas";
import { plataExacta, totalReserva } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Factura de una reserva" };

// La factura de una reserva que el cliente ya retiró. Si era un pedido de
// varios productos, va todo lo que se llevó en una sola factura.
export default async function PaginaFacturaReserva({ params }: { params: Promise<{ id: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "facturas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const conf = configARCA();
  const supabase = await supabaseServidor();
  const campos = "id, pedido, producto_nombre, cantidad, precio_unitario, descuento, comprador_id, comprador:perfiles!reservas_comprador_id_fkey(nombre)";
  const { data: esta } = await supabase.from("reservas").select(campos).eq("id", id).eq("comercio_id", a.comercio.id).eq("estado", "retirada").maybeSingle();
  if (!esta || !conf) notFound();
  const { data: delPedido } = esta.pedido
    ? await supabase.from("reservas").select(campos).eq("comercio_id", a.comercio.id).eq("pedido", esta.pedido).eq("comprador_id", esta.comprador_id).eq("estado", "retirada").order("id")
    : { data: null };
  const reservas = delPedido?.length ? delPedido : [esta];
  const ids = reservas.map((x) => x.id);
  const [{ data: facturas }, { data: datos }] = await Promise.all([
    supabase.from("facturas").select("id, tipo, punto_venta, numero, estado, total, error, devolucion_id").eq("comercio_id", a.comercio.id).overlaps("reservas", ids).order("id"),
    supabase.from("arca_datos").select("probada_en, entorno, condicion").eq("comercio_id", a.comercio.id).maybeSingle(),
  ]);
  const totales = reservas.map((x) => totalReserva(x));
  const total = totales.some((t) => t == null) ? null : Math.round(totales.reduce<number>((t, x) => t + (x ?? 0), 0) * 100) / 100;

  return (
    <div className="mx-auto max-w-lg">
      <Encabezado titulo="Factura de una reserva" detalle={reservas.length > 1 ? "Todo lo que el cliente retiró de este pedido va en una sola factura." : undefined} />
      <section className="caja mb-4 p-4 text-sm">
        <h2 className="font-black">{esta.comprador?.nombre || "Cliente"}</h2>
        <ul className="mt-2 space-y-1">
          {reservas.map((x, i) => (
            <li key={x.id} className="flex justify-between gap-3">
              <span className="min-w-0 break-words">
                {x.producto_nombre} × {x.cantidad}
              </span>
              <span className="shrink-0">{totales[i] == null ? "Sin precio" : plataExacta(totales[i]!)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 flex justify-between border-t border-marino/10 pt-2 font-black">
          <span>Total</span>
          <span>{total == null ? "—" : plataExacta(total)}</span>
        </p>
        {total == null ? <p className="mt-2 text-xs text-marino/70">Hay un producto sin precio: esta reserva no se puede facturar desde acá.</p> : null}
      </section>
      <FacturaDeVenta
        de={{ reservas: ids }}
        emisor={datos?.condicion ?? "monotributo"}
        lista={!!datos?.probada_en && datos.entorno === conf.entorno}
        facturas={(facturas ?? []).map((f) => ({ id: f.id, tipo: f.tipo, numero: f.numero ? numeroFactura(f.punto_venta, f.numero) : null, estado: f.estado, total: Number(f.total), error: f.error, devolucion_id: f.devolucion_id }))}
        devolucionesSinNota={[]}
        anulada={false}
        quedaPorFacturar={total ?? 0}
        cliente={esta.comprador?.nombre ?? null}
        abierto={false}
      />
      <Link href="/panel/reservas" className="mt-4 inline-block text-sm underline">
        Volver a Reservas
      </Link>
    </div>
  );
}
