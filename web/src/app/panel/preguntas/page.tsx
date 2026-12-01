import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SeccionPreguntas } from "@/app/(sitio)/comerciante/seccion-preguntas";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Preguntas" };

export default async function Pagina({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "preguntas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error } = await searchParams;
  return (
    <>
      <Encabezado titulo="Preguntas" detalle="Lo que preguntan los vecinos en la página de tus productos. La pregunta y tu respuesta quedan a la vista de todos." />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="caja p-4 sm:p-6">
        <SeccionPreguntas comercio={a.comercio} conTitulo={false} />
      </div>
    </>
  );
}
