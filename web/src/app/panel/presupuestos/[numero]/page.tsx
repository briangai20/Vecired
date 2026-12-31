import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BotonImprimir } from "@/app/panel/comprobante/[numero]/imprimir";
import { HojaPresupuesto } from "@/components/gestion/hoja-presupuesto";
import { BotonPDFPresupuesto } from "@/components/gestion/pdf-presupuesto";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { Bloqueado } from "@/components/panel/partes";
import { fechaAR } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { estadoPresupuesto, fechaVence, mensajePresupuesto, numeroPresupuesto, type DatosPresupuesto } from "@/lib/panel/presupuestos";
import { aPresupuesto, COLUMNAS_PRESUPUESTO } from "@/lib/panel/presupuestos-datos";
import { SECCIONES } from "@/lib/panel/secciones";
import { SITIO } from "@/lib/sitio";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { Cancelar } from "./cancelar";

export const metadata: Metadata = { title: "Presupuesto" };

const BOTON = "rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5";

export default async function PaginaPresupuesto({ params }: { params: Promise<{ numero: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const acceso = estadoSeccion(a, SECCIONES.find((s) => s.id === "presupuestos")!);
  if (acceso !== "ok") return <Bloqueado motivo={acceso} plan={a.plan} />;
  const numero = Number((await params).numero);
  if (!Number.isInteger(numero) || numero < 1) notFound();
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("presupuestos").select(COLUMNAS_PRESUPUESTO).eq("comercio_id", a.comercio.id).eq("numero", numero).maybeSingle();
  if (!data) notFound();
  const p = aPresupuesto(data);
  const c = a.comercio;
  const ids = p.items.flatMap((i) => (i.producto ? [i.producto] : []));
  const [{ data: fiscal }, { data: productos }] = await Promise.all([
    supabase.from("arca_datos").select("cuit, razon_social, condicion, inicio_actividades, ingresos_brutos").eq("comercio_id", c.id).maybeSingle(),
    supabase.from("productos").select("id, codigo").eq("comercio_id", c.id).in("id", ids),
  ]);
  const codigos = new Map(productos?.map((x) => [x.id, x.codigo]));
  const datos: DatosPresupuesto = {
    ...p,
    items: p.items.map((i) => ({ ...i, codigo: i.producto ? codigos.get(i.producto) : null })),
    comercio: {
      nombre: c.nombre,
      rubro: c.rubro,
      direccion: c.direccion,
      whatsapp: c.whatsapp,
      logo: c.logo_url,
      fiscal: fiscal ? { razon: fiscal.razon_social, cuit: fiscal.cuit, condicion: fiscal.condicion, iibb: fiscal.ingresos_brutos, inicio: fiscal.inicio_actividades } : null,
    },
  };
  const estado = estadoPresupuesto(p, fechaAR(new Date()));
  return (
    <div className="mx-auto max-w-3xl print:max-w-none">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonWhatsapp telefono={p.telefono} texto={mensajePresupuesto(p, c.nombre, `${SITIO}/presupuesto/${p.enlace}`)} titulo="Mandar el presupuesto por WhatsApp" className="rounded-xl bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1ebe5a]">
          Mandar por WhatsApp
        </BotonWhatsapp>
        <BotonPDFPresupuesto datos={datos} className={BOTON} />
        <BotonImprimir conPDF />
        <Link href="/panel/presupuestos" className={BOTON}>
          Todos los presupuestos
        </Link>
      </div>
      {!c.logo_url && puede(a, "comercio") ? (
        <p className="mb-4 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm text-marino print:hidden">
          Todavía no subiste tu logo: salen tus iniciales.{" "}
          <Link href="/panel/comercio" className="font-semibold underline">
            Subirlo en Mi comercio
          </Link>
        </p>
      ) : null}
      <HojaPresupuesto datos={datos} sello={estado === "cancelado" ? "CANCELADO" : null} />
      <section className="caja mt-4 p-4 text-sm print:hidden">
        {estado === "vendido" ? (
          <p>
            ✔ Se vendió:{" "}
            <Link href={`/panel/comprobante/${p.venta}`} className="font-semibold underline">
              ver la venta N.º {numeroPresupuesto(p.venta!)}
            </Link>
          </p>
        ) : (
          <>
            <p className="mb-2">
              {estado === "vencido" ? (
                <b className="text-[#b45309]">Venció el {fechaVence(p.vence)}. Podés cobrarlo igual con estos precios, o cambiarlo para actualizarlos.</b>
              ) : estado === "cancelado" ? (
                "Está cancelado."
              ) : (
                "¿El cliente lo aceptó? Pasalo al mostrador: ya va con los productos y estos precios."
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {estado !== "cancelado" ? (
                <Link href={`/panel/mostrador?presupuesto=${p.numero}&para=vender`} className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
                  Cobrarlo en el mostrador
                </Link>
              ) : null}
              <Link href={`/panel/mostrador?presupuesto=${p.numero}`} className={BOTON}>
                Cambiarlo
              </Link>
              <Cancelar id={p.id} cancelado={estado === "cancelado"} />
            </div>
          </>
        )}
      </section>
    </div>
  );
}
