import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ContenidoEstadisticas, leerPeriodo } from "@/app/(sitio)/comerciante/estadisticas/contenido";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Estadísticas" };

// Los números del comercio: solo el dueño (o quien él autorice).
export default async function PaginaEstadisticas({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "estadisticas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { periodo } = await searchParams;
  return (
    <>
      <Encabezado titulo="Estadísticas" detalle="Ventas, reservas, clientes, productos y reseñas, con gráficos. Solo lo ve el dueño." />
      <div className="space-y-4">
        <ContenidoEstadisticas comercio={a.comercio} periodo={leerPeriodo(periodo)} base="/panel/estadisticas" caja="caja p-4 sm:p-6" />
      </div>
    </>
  );
}
