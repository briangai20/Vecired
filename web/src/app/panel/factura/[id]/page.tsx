import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { Bloqueado } from "@/components/panel/partes";
import type { Desglose, Renglon } from "@/lib/arca/iva";
import { numeroFactura, urlQR } from "@/lib/arca/piezas";
import { esNotaCredito, NOMBRE_TIPO } from "@/lib/arca/tipos";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonImprimir } from "../../comprobante/[numero]/imprimir";
import { HojaFactura, type DatosHoja } from "../hoja";

export const metadata: Metadata = { title: "Factura" };

// La factura electrónica (o nota de crédito) emitida, con su CAE y el QR de
// ARCA, para imprimir o guardar en PDF.
export default async function PaginaFactura({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ imprimir?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "facturas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const [{ id: idTxt }, { imprimir }] = await Promise.all([params, searchParams]);
  const id = Number(idTxt);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await supabaseServidor();
  const [{ data: f }, { data: datos }] = await Promise.all([
    supabase.from("facturas").select("*, venta:ventas(numero, medio_pago)").eq("id", id).eq("comercio_id", a.comercio.id).maybeSingle(),
    supabase.from("arca_datos").select("cuit, razon_social, domicilio, condicion, inicio_actividades, ingresos_brutos").eq("comercio_id", a.comercio.id).maybeSingle(),
  ]);
  if (!f || f.estado !== "emitida" || !f.numero || !f.cae || !datos) notFound();
  const { data: original } = f.asociada_id ? await supabase.from("facturas").select("tipo, punto_venta, numero").eq("id", f.asociada_id).maybeSingle() : { data: null };

  const qr = await QRCode.toDataURL(
    urlQR({ fecha: f.fecha.replace(/-/g, ""), cuit: f.cuit_emisor, ptoVta: f.punto_venta, tipo: f.tipo, numero: f.numero, total: Number(f.total), docTipo: f.doc_tipo, docNro: f.doc_nro, cae: f.cae }),
    { margin: 1, width: 220 },
  );
  const deVenta = f.venta ? ` (venta N.º ${String(f.venta.numero).padStart(5, "0")})` : "";
  const hoja: DatosHoja = {
    tipo: f.tipo,
    numero: numeroFactura(f.punto_venta, f.numero),
    fecha: f.fecha,
    total: Number(f.total),
    prueba: f.entorno === "homologacion",
    emisor: { razon: datos.razon_social, domicilio: datos.domicilio, cuit: f.cuit_emisor, condicion: f.condicion_emisor ?? datos.condicion, iibb: datos.ingresos_brutos, inicio: datos.inicio_actividades },
    receptor: { nombre: f.receptor_nombre, domicilio: f.receptor_domicilio, docTipo: f.doc_tipo, docNro: f.doc_nro, condicion: f.condicion_receptor },
    condicionVenta: f.venta?.medio_pago === "fiado" ? "Cuenta corriente" : "Contado",
    anula: original?.numero ? `${NOMBRE_TIPO[original.tipo]} N.º ${numeroFactura(original.punto_venta, original.numero)}` : null,
    renglones: (f.renglones ?? []) as Renglon[],
    detalle: (esNotaCredito(f.tipo) ? (f.devolucion_id ? "Devolución de mercadería" : f.reservas ? "Anulación de la factura" : "Anulación de la venta") : "Venta de mercadería") + deVenta,
    alicuotas: (f.alicuotas ?? []) as Desglose[],
    cae: f.cae,
    caeVence: f.cae_vence,
    qr,
  };

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonImprimir auto={imprimir === "1"} />
        {f.venta ? (
          <Link href={`/panel/comprobante/${f.venta.numero}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Volver a la venta
          </Link>
        ) : f.reservas ? (
          <Link href={`/panel/factura/reserva/${f.reservas[0]}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Volver a la reserva
          </Link>
        ) : null}
        <Link href="/panel/facturas" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Todas las facturas
        </Link>
      </div>

      <HojaFactura f={hoja} />
    </div>
  );
}
