import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { CarpetaDelMes } from "@/components/gestion/carpeta-mes";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { fechaAR } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { carpetaDelMes, mesDeCarpeta } from "@/lib/panel/contador";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { AccesosContador } from "./accesos";

export const metadata: Metadata = { title: "Carpeta del contador" };

// Lo de cada mes, junto, para el contador; y el enlace para que entre solo a mirar.
export default async function PaginaContador({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "contador")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const actual = hoyAR().fecha.slice(0, 7);
  const alta = fechaAR(new Date(a.comercio.creado_en)).slice(0, 7);
  const mes = mesDeCarpeta((await searchParams).mes, actual, alta);
  const supabase = await supabaseServidor();
  const dueno = puede(a, "plan");
  const [c, { data: accesos }] = await Promise.all([
    carpetaDelMes(supabase, a.comercio.id, mes),
    dueno ? supabase.from("accesos_contador").select("id, nombre, vence, ultimo_ingreso").eq("comercio_id", a.comercio.id).gt("vence", new Date().toISOString()).order("id") : { data: [] },
  ]);
  return (
    <>
      <Encabezado
        titulo="Carpeta del contador"
        detalle="Lo de cada mes, junto: bajalo en Excel o dale un enlace a tu contador para que lo mire cuando lo necesite."
        acciones={
          <Link href="/panel/caja" className="text-sm font-semibold underline">
            Volver a Ventas y caja
          </Link>
        }
      />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="min-w-0">
          <CarpetaDelMes c={c} mes={mes} actual={actual} alta={alta} ruta="/panel/contador" planilla="/panel/caja/planilla" />
          {puede(a, "productos") ? null : <p className="mt-2 text-xs text-marino/65">No tenés permiso para ver las compras: por eso figuran en cero.</p>}
        </div>
        {dueno ? <AccesosContador accesos={accesos ?? []} comercio={a.comercio.nombre} /> : null}
      </div>
    </>
  );
}
