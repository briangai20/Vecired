import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SeccionOfertas } from "@/app/(sitio)/comerciante/seccion-ofertas";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Ofertas" };

export default async function Pagina({ searchParams }: { searchParams: Promise<{ error?: string; producto?: string; hasta?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "ofertas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error, producto, hasta } = await searchParams;
  return (
    <>
      <PartesSeccion acceso={a} actual="ofertas" />
      <Encabezado titulo="Ofertas" detalle="Aparecen arriba de todo en la portada y en la sección Ofertas. Hasta 10 a la vez, de hasta 60 días." />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="caja p-4 sm:p-6">
        <SeccionOfertas comercio={a.comercio} conTitulo={false} inicial={{ producto: Number(producto) || null, hasta: hasta ?? null }} />
      </div>
    </>
  );
}
