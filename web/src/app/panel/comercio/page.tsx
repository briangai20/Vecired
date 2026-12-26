import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SeccionComercio } from "@/app/(sitio)/comerciante/seccion-comercio";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Mi comercio" };

export default async function PaginaComercio({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "comercio")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error } = await searchParams;
  return (
    <>
      <Encabezado
        titulo="Mi comercio"
        detalle="Datos, horario, logo, ubicación en el mapa, días que cerrás y baja del comercio."
        acciones={
          <Link href="/panel/comercio/cartel" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
            Cartel con QR
          </Link>
        }
      />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="space-y-5">
        <SeccionComercio comercio={a.comercio} caja="caja p-4 sm:p-6" />
      </div>
    </>
  );
}
