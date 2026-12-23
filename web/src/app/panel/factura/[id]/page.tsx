import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import QRCode from "qrcode";
import { Bloqueado } from "@/components/panel/partes";
import { CONDICIONES_RECEPTOR, NOMBRE_TIPO, numeroFactura, urlQR } from "@/lib/arca/piezas";
import { cuitConGuiones } from "@/lib/cuit";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonImprimir } from "../../comprobante/[numero]/imprimir";
import { porUnidad, textoCantidad, vaSuelto } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Factura" };

const DOC: Record<number, string> = { 80: "CUIT", 86: "CUIL", 96: "DNI" };
const CONDICION: Record<number, string> = Object.fromEntries(Object.values(CONDICIONES_RECEPTOR).map((c) => [c.id, c.t]));
const fecha = (f: string) => f.split("-").reverse().join("/");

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
    supabase.from("facturas").select("*, venta:ventas(numero, venta_items(id, nombre, cantidad, unidad, precio_unitario))").eq("id", id).eq("comercio_id", a.comercio.id).maybeSingle(),
    supabase.from("arca_datos").select("cuit, razon_social, domicilio, condicion, inicio_actividades, ingresos_brutos").eq("comercio_id", a.comercio.id).maybeSingle(),
  ]);
  if (!f || f.estado !== "emitida" || !f.numero || !f.cae || !datos) notFound();
  const { data: original } = f.asociada_id ? await supabase.from("facturas").select("tipo, punto_venta, numero").eq("id", f.asociada_id).maybeSingle() : { data: null };

  const qr = await QRCode.toDataURL(
    urlQR({ fecha: f.fecha.replace(/-/g, ""), cuit: f.cuit_emisor, ptoVta: f.punto_venta, tipo: f.tipo, numero: f.numero, total: Number(f.total), docTipo: f.doc_tipo, docNro: f.doc_nro, cae: f.cae }),
    { margin: 1, width: 220 },
  );
  // Si es la factura de la venta entera, se detallan sus productos; si no
  // (una parte devuelta antes, o una nota de crédito), va un solo renglón.
  const items = [...(f.venta?.venta_items ?? [])].sort((x, y) => x.id - y.id);
  const sumaItems = items.reduce((t, i) => t + Number(i.precio_unitario) * i.cantidad, 0);
  const detallado = f.tipo === 11 && items.length > 0 && Math.abs(sumaItems - Number(f.total)) < 0.01;
  const prueba = f.entorno === "homologacion";

  return (
    <div className="mx-auto max-w-md">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonImprimir auto={imprimir === "1"} />
        {f.venta ? (
          <Link href={`/panel/comprobante/${f.venta.numero}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Volver a la venta
          </Link>
        ) : null}
        <Link href="/panel/facturas" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Todas las facturas
        </Link>
      </div>

      <article className="caja p-5 text-sm text-marino print:rounded-none print:p-0 print:shadow-none">
        {prueba ? <p className="mb-3 rounded-lg border-2 border-[#b45309] py-1 text-center text-xs font-black tracking-widest text-[#b45309]">PRUEBA · SIN VALIDEZ FISCAL</p> : null}
        <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 border-b border-marino/30 pb-3">
          <div className="min-w-0 text-xs">
            <p className="text-sm font-black break-words">{datos.razon_social}</p>
            <p className="break-words">{datos.domicilio}</p>
            <p>{datos.condicion === "exento" ? "IVA exento" : "Responsable monotributo"}</p>
          </div>
          <div className="grid h-12 w-12 place-items-center rounded-lg border-2 border-marino text-2xl font-black">C</div>
          <div className="min-w-0 text-right text-xs">
            <p className="text-sm font-black">{NOMBRE_TIPO[f.tipo]}</p>
            <p>N.º {numeroFactura(f.punto_venta, f.numero)}</p>
            <p>Fecha {fecha(f.fecha)}</p>
            <p>CUIT {cuitConGuiones(f.cuit_emisor)}</p>
            {datos.ingresos_brutos ? <p>IIBB {datos.ingresos_brutos}</p> : null}
            {datos.inicio_actividades ? <p>Inicio act. {fecha(datos.inicio_actividades)}</p> : null}
          </div>
        </header>

        <div className="border-b border-marino/30 py-2 text-xs">
          <p>
            <b>Cliente:</b> {f.receptor_nombre ?? (f.doc_tipo === 99 ? "Consumidor final" : "—")}
            {DOC[f.doc_tipo] ? ` · ${DOC[f.doc_tipo]} ${f.doc_tipo === 96 ? f.doc_nro : cuitConGuiones(f.doc_nro)}` : ""}
          </p>
          <p>
            <b>Condición frente al IVA:</b> {CONDICION[f.condicion_receptor] ?? "Consumidor final"}
          </p>
          {original?.numero ? (
            <p>
              <b>Anula:</b> {NOMBRE_TIPO[original.tipo]} N.º {numeroFactura(original.punto_venta, original.numero)}
            </p>
          ) : null}
        </div>

        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-marino/60">
              <th className="pb-1 font-normal">Cant.</th>
              <th className="pb-1 font-normal">Detalle</th>
              <th className="pb-1 text-right font-normal">Importe</th>
            </tr>
          </thead>
          <tbody>
            {detallado ? (
              items.map((i) => (
                <tr key={i.id} className="align-top">
                  <td className="py-0.5 pr-2">{textoCantidad(i.cantidad, i.unidad)}</td>
                  <td className="py-0.5 pr-2">
                    {i.nombre}
                    {vaSuelto(i.unidad) ? (
                      <span className="block text-marino/55">
                        {plata(Number(i.precio_unitario))}
                        {porUnidad(i.unidad)}
                      </span>
                    ) : i.cantidad > 1 ? (
                      <span className="block text-marino/55">{plata(Number(i.precio_unitario))} c/u</span>
                    ) : null}
                  </td>
                  <td className="py-0.5 text-right whitespace-nowrap">{plata(Number(i.precio_unitario) * i.cantidad)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-0.5 pr-2">1</td>
                <td className="py-0.5 pr-2">
                  {f.tipo === 13 ? (f.devolucion_id ? "Devolución de mercadería" : "Anulación de la venta") : "Venta de mercadería"}
                  {f.venta ? ` (venta N.º ${String(f.venta.numero).padStart(5, "0")})` : ""}
                </td>
                <td className="py-0.5 text-right whitespace-nowrap">{plata(Number(f.total))}</td>
              </tr>
            )}
          </tbody>
        </table>

        <div className="mt-2 flex items-baseline justify-between border-t border-marino/30 pt-2">
          <span className="text-xs">Importe total</span>
          <span className="text-lg font-black">{plata(Number(f.total))}</span>
        </div>

        <footer className="mt-4 flex items-center gap-3 border-t border-marino/30 pt-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR de ARCA para verificar la factura" width={110} height={110} className="shrink-0" />
          <div className="min-w-0 text-xs">
            <p className="font-black">Comprobante autorizado por ARCA</p>
            <p>CAE: {f.cae}</p>
            {f.cae_vence ? <p>Vencimiento del CAE: {fecha(f.cae_vence)}</p> : null}
            <p className="mt-1 text-[11px] text-marino/60">Hecho con VeciRed.</p>
          </div>
        </footer>
      </article>
    </div>
  );
}
