import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SeccionReservas } from "@/app/(sitio)/comerciante/seccion-reservas";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Reservas" };

export default async function PaginaReservas({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "reservas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error } = await searchParams;
  return (
    <>
      <Encabezado titulo="Reservas" detalle="Respondé cada reserva, confirmá el retiro con el código y hablá con el cliente." />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="caja p-4 sm:p-6">
        <SeccionReservas comercio={a.comercio} usuarioId={a.usuario.id} conTitulo={false} puedeFrases={a.permisos.includes("comercio")} />
      </div>
    </>
  );
}
