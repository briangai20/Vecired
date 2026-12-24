import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ContenidoEstadisticas, leerPeriodo } from "@/app/(sitio)/comerciante/estadisticas/contenido";
import Link from "next/link";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion, incluye, usa } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { VentasLocal } from "./ventas-local";

export const metadata: Metadata = { title: "Estadísticas" };

// Los números del comercio: solo el dueño (o quien él autorice).
export default async function PaginaEstadisticas({ searchParams }: { searchParams: Promise<{ periodo?: string; lapso?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "estadisticas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  // Un solo período para toda la pantalla ("lapso" es de enlaces viejos).
  const { periodo: elegido, lapso } = await searchParams;
  const periodo = leerPeriodo(elegido ?? lapso);
  return (
    <>
      <Encabezado
        titulo="Estadísticas"
        detalle="Ventas, reservas, clientes, productos y reseñas, con gráficos. Solo lo ve el dueño."
        acciones={
          <Link href="/panel/semana" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
            Resumen de la semana
          </Link>
        }
      />
      <div className="space-y-4">
        {incluye(a, "stock") ? <VentasLocal comercio={a.comercio.id} conCompras={usa(a, "compras")} periodo={periodo} /> : null}
        <ContenidoEstadisticas comercio={a.comercio} periodo={periodo} base="/panel/estadisticas" caja="caja p-4 sm:p-6" />
      </div>
    </>
  );
}
