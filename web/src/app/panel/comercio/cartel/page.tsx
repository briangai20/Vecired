import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { Cartel } from "./cartel";

export const metadata: Metadata = { title: "Cartel con QR" };

// Una hoja para pegar en el local: el cliente apunta con la cámara y entra a la página del comercio.
export default async function PaginaCartel() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "comercio")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const c = a.comercio;
  return (
    <>
      <div className="print:hidden">
        <Encabezado
          titulo="Cartel con QR"
          detalle="Pegalo en la vidriera o al lado de la caja. Tus clientes apuntan con la cámara del celular y entran directo a tu página para reservar."
          acciones={
            <Link href="/panel/comercio" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
              Volver a Mi comercio
            </Link>
          }
        />
      </div>
      {c.aprobado ? (
        <Cartel id={c.id} nombre={c.nombre} sinLogo={!c.logo_url} />
      ) : (
        <p className="caja p-6 text-sm">Vas a poder imprimir el cartel cuando aprobemos tu comercio: hasta entonces tu página todavía no se ve.</p>
      )}
    </>
  );
}
