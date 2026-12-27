import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CarpetaDelMes } from "@/components/gestion/carpeta-mes";
import { LogoVeciRed } from "@/components/logo";
import { fechaAR } from "@/lib/formato";
import { carpetaDelMes, mesDeCarpeta } from "@/lib/panel/contador";
import { abrirCarpeta } from "@/lib/panel/contador-acceso";
import { hoyAR } from "@/lib/panel/gestion";

export const metadata: Metadata = { title: "Carpeta del contador", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Lo que abre el contador: sin cuenta, con un enlace que no se puede adivinar.
// Solo mira y baja el Excel; el comercio se lo puede sacar cuando quiera.
export default function PaginaCarpeta({ params, searchParams }: { params: Promise<{ clave: string }>; searchParams: Promise<{ mes?: string }> }) {
  return (
    <div className="panel-claro flex-1 bg-[#eef1f6] px-3 py-6 text-marino sm:px-6">
      <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse rounded-2xl bg-white" />}>
        <Contenido params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params, searchParams }: { params: Promise<{ clave: string }>; searchParams: Promise<{ mes?: string }> }) {
  await connection();
  const { clave } = await params;
  const r = await abrirCarpeta(clave, (await headers()).get("user-agent"));
  if (!r)
    return (
      <div className="caja mx-auto max-w-md p-8 text-center">
        <h1 className="text-lg font-bold">Este enlace no funciona</h1>
        <p className="mt-2 text-sm">Puede estar incompleto, vencido o dado de baja. Pedile uno nuevo al comercio.</p>
      </div>
    );
  const actual = hoyAR().fecha.slice(0, 7);
  const alta = fechaAR(new Date(r.comercio.creado_en)).slice(0, 7);
  const mes = mesDeCarpeta((await searchParams).mes, actual, alta);
  const c = await carpetaDelMes(r.db, r.comercio.id, mes);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-black break-words">{r.comercio.nombre}</h1>
      <p className="mt-1 mb-5 text-sm text-marino/70">Carpeta para el contador. Es un enlace privado: no lo compartas.</p>
      <CarpetaDelMes c={c} mes={mes} actual={actual} alta={alta} ruta={`/contador/${clave}`} planilla={`/contador/${clave}/planilla`} />
      <Link href="/" className="mt-8 flex items-center justify-center gap-2 text-xs text-marino/60">
        <LogoVeciRed className="h-6 w-6 rounded-md bg-marino p-0.5" /> Hecho con VeciRed
      </Link>
    </div>
  );
}
