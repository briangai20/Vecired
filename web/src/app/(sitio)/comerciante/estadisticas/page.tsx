import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { ContenidoEstadisticas, leerPeriodo } from "./contenido";

export const metadata: Metadata = { title: "Estadísticas del comercio" };

export default function PaginaEstadisticas({ searchParams }: PageProps<"/comerciante/estadisticas">) {
  return (
    <Suspense fallback={<div className="tarjeta h-96 animate-pulse rounded-3xl" />}>
      <Estadisticas searchParams={searchParams} />
    </Suspense>
  );
}

async function Estadisticas({ searchParams }: Pick<PageProps<"/comerciante/estadisticas">, "searchParams">) {
  const usuario = await usuarioActual();
  const { periodo: p } = await searchParams;
  const periodo = leerPeriodo(p);

  if (!usuario || usuario.rol !== "comerciante") {
    return (
      <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
        <h1 className="text-xl font-bold">Estadísticas del comercio</h1>
        <p className="mt-2 text-sm text-white/85">Entrá con tu cuenta de comerciante para verlas.</p>
        <Link href="/ingresar?siguiente=/comerciante/estadisticas" className="boton mt-5 inline-block rounded-xl px-5 py-2.5 text-sm font-semibold">
          Ingresar
        </Link>
      </div>
    );
  }

  const supabase = await supabaseServidor();
  const { data: comercio } = await supabase.from("comercios").select("id, nombre, creado_en").eq("dueno_id", usuario.id).order("id").limit(1).maybeSingle();
  if (!comercio) {
    return (
      <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
        <p className="font-semibold">Todavía no cargaste tu comercio.</p>
        <Link href="/comerciante" className="boton mt-4 inline-block rounded-xl px-5 py-2.5 text-sm font-semibold">
          Ir al panel
        </Link>
      </div>
    );
  }

  return <ContenidoEstadisticas comercio={comercio} periodo={periodo} base="/comerciante/estadisticas" caja="tarjeta rounded-3xl p-5 sm:p-6" />;
}
