import { redirect } from "next/navigation";
import { Suspense } from "react";

// Las estadísticas están en el panel del comercio.
export default function PaginaEstadisticas({ searchParams }: PageProps<"/comerciante/estadisticas">) {
  return (
    <Suspense fallback={null}>
      <Redirigir searchParams={searchParams} />
    </Suspense>
  );
}

async function Redirigir({ searchParams }: Pick<PageProps<"/comerciante/estadisticas">, "searchParams">) {
  const { periodo } = await searchParams;
  redirect(typeof periodo === "string" ? `/panel/estadisticas?periodo=${encodeURIComponent(periodo)}` : "/panel/estadisticas");
  return null;
}
