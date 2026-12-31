import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { HojaPresupuesto } from "@/components/gestion/hoja-presupuesto";
import { BotonPDFPresupuesto } from "@/components/gestion/pdf-presupuesto";
import { LogoVeciRed } from "@/components/logo";
import { fechaAR } from "@/lib/formato";
import { enlaceWhatsapp } from "@/lib/panel/gestion";
import { itemsDe } from "@/lib/panel/presupuestos-datos";
import { fechaVence, numeroPresupuesto, type DatosPresupuesto } from "@/lib/panel/presupuestos";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Presupuesto", robots: { index: false, follow: false }, referrer: "no-referrer" };

// Lo que abre el cliente desde WhatsApp: sin cuenta, con un enlace que no se
// puede adivinar. La base devuelve solo lo que va impreso (ver_presupuesto).
export default function PaginaPresupuestoCliente({ params }: { params: Promise<{ enlace: string }> }) {
  return (
    <div className="panel-claro flex-1 bg-[#eef1f6] px-3 py-6 print:bg-white print:p-0">
      <Suspense fallback={<div className="mx-auto h-96 max-w-3xl animate-pulse rounded-2xl bg-white" />}>
        <Contenido params={params} />
      </Suspense>
    </div>
  );
}

async function Contenido({ params }: { params: Promise<{ enlace: string }> }) {
  await connection(); // se arma en el momento: depende de la fecha de hoy
  const { enlace } = await params;
  const valido = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(enlace);
  const supabase = await supabaseServidor();
  const { data } = valido ? await supabase.rpc("ver_presupuesto", { p_enlace: enlace }) : { data: null };
  if (!data)
    return (
      <div className="caja mx-auto max-w-md p-8 text-center text-marino">
        <h1 className="text-lg font-bold">No encontramos este presupuesto</h1>
        <p className="mt-2 text-sm">Fijate si el enlace está completo o pedíselo de nuevo al comercio.</p>
      </div>
    );
  const p = data as unknown as Omit<DatosPresupuesto, "fecha" | "items"> & { creado: string; items: unknown; cancelado: boolean };
  const datos: DatosPresupuesto = { ...p, items: itemsDe(p.items), subtotal: Number(p.subtotal), total: Number(p.total), fecha: p.creado };
  const vencido = p.vence < fechaAR(new Date());
  return (
    <div className="mx-auto max-w-3xl print:max-w-none">
      {vencido && !p.cancelado ? (
        <p className="mb-4 rounded-xl border-l-4 border-[#b45309] bg-[#b45309]/10 px-3 py-2 text-sm text-marino print:hidden">Este presupuesto venció el {fechaVence(p.vence)}. Consultale al comercio si mantiene los precios.</p>
      ) : null}
      <HojaPresupuesto datos={datos} sello={p.cancelado ? "CANCELADO" : null} />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 print:hidden">
        {p.comercio.whatsapp ? (
          <a
            href={enlaceWhatsapp(p.comercio.whatsapp, `Hola, te escribo por el presupuesto N.º ${numeroPresupuesto(p.numero)}.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-xl bg-[#25d366] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#1ebe5a]"
          >
            Responder por WhatsApp
          </a>
        ) : null}
        <BotonPDFPresupuesto datos={datos} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5" />
      </div>
      <Link href="/" className="mt-6 flex items-center justify-center gap-2 text-xs text-marino/60 print:hidden">
        <LogoVeciRed className="h-6 w-6 rounded-md bg-marino p-0.5" /> Hecho con VeciRed
      </Link>
    </div>
  );
}
