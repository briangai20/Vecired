import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { reactivarComercio } from "@/app/(sitio)/cuenta/acciones";
import { BotonEnviar } from "@/components/boton-enviar";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { pasarAComerciante } from "./acciones";
import { FormComercio } from "./form-comercio";

export const metadata: Metadata = { title: "Mi comercio" };

// El panel del comercio está en /panel. Esta dirección queda para entrar:
// sumar el comercio (sin cuenta o sin comercio cargado), avisar si la cuenta es
// de comprador o reactivar un comercio dado de baja. Si ya tiene comercio, lo
// manda a la sección del panel que corresponde (los avisos y mails viejos
// apuntan a /comerciante?seccion=…).
const A_PANEL: Record<string, string> = {
  reservas: "/panel/reservas",
  mostrador: "/panel/mostrador",
  productos: "/panel/productos",
  preguntas: "/panel/preguntas",
  ofertas: "/panel/ofertas",
  resenas: "/panel/resenas",
  configuracion: "/panel/comercio",
};

export default function PaginaComerciante({ searchParams }: PageProps<"/comerciante">) {
  return (
    <Suspense fallback={<div className="tarjeta h-96 animate-pulse rounded-3xl" />}>
      <Entrada searchParams={searchParams} />
    </Suspense>
  );
}

async function Entrada({ searchParams }: Pick<PageProps<"/comerciante">, "searchParams">) {
  const usuario = await usuarioActual();
  const { seccion, error } = await searchParams;

  if (!usuario) {
    return (
      <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
        <h1 className="text-2xl font-bold">Sumá tu comercio a VeciRed</h1>
        <p className="mt-2 text-sm text-white/85">
          Publicá tus productos con precio y stock, recibí reservas de vecinos de tu zona y que te retiren en el local. Los primeros 3 meses son gratis.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/ingresar?modo=crear&siguiente=/comerciante" className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
            Crear cuenta de comerciante
          </Link>
          <Link href="/ingresar?siguiente=/comerciante" className="rounded-xl border border-white/40 px-5 py-2.5 text-sm hover:bg-white/10">
            Ya tengo cuenta
          </Link>
        </div>
        <Link href="/comercios" className="mt-4 inline-block rounded-xl border border-white/30 px-4 py-2 text-sm transition hover:border-white/60 hover:bg-white/10">
          Conocé cómo funciona y cuánto cuesta
        </Link>
      </div>
    );
  }

  if (usuario.rol !== "comerciante") {
    return (
      <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
        <h1 className="text-xl font-bold">¿Querés vender en VeciRed?</h1>
        <p className="mt-2 text-sm text-white/85">
          Tu cuenta es para comprar. Pasala a cuenta de comerciante y cargá tu comercio: vas a seguir pudiendo reservar como cualquier vecino, con tus
          mismas reservas y favoritos.
        </p>
        {typeof error === "string" ? (
          <p role="alert" className="mt-3 text-sm font-semibold text-(--t-mal)">
            {error}
          </p>
        ) : null}
        <form action={pasarAComerciante} className="mt-6">
          <BotonEnviar enviando="Cambiando…" className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
            Quiero vender: cargar mi comercio
          </BotonEnviar>
        </form>
        <Link href="/comercios" className="mt-4 inline-block text-sm underline">
          Conocé cómo funciona y cuánto cuesta
        </Link>
      </div>
    );
  }

  const supabase = await supabaseServidor();
  const [{ data: comercio }, { data: zonas }] = await Promise.all([
    supabase.from("comercios").select("*").eq("dueno_id", usuario.id).order("id").limit(1).maybeSingle(),
    supabase.from("zonas").select("*").order("nombre"),
  ]);

  if (comercio?.dado_de_baja_en) {
    return (
      <div className="tarjeta mx-auto max-w-xl rounded-3xl p-8 text-center">
        <h1 className="text-2xl font-bold">{comercio.nombre} está dado de baja</h1>
        <p className="mt-2 text-sm text-white/85">
          Nadie lo ve en VeciRed, pero guardamos tus productos y datos. Podés seguir usando tu cuenta para reservar como cualquier vecino, o volver a
          publicarlo cuando quieras.
        </p>
        <form action={reactivarComercio} className="mt-6">
          <BotonEnviar enviando="Reactivando…" className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
            Reactivar mi comercio
          </BotonEnviar>
        </form>
      </div>
    );
  }

  if (!comercio) {
    return (
      <div className="tarjeta rounded-3xl p-6">
        <h1 className="text-2xl font-bold">Hola{usuario.nombre ? `, ${usuario.nombre.split(" ")[0]}` : ""}. Cargá tu comercio</h1>
        <p className="mt-1 mb-6 text-sm text-white/85">Con estos datos te encuentran los vecinos. Después cargás los productos.</p>
        <FormComercio comercio={null} zonas={zonas ?? []} franjas={[]} />
      </div>
    );
  }

  const destino = (typeof seccion === "string" && A_PANEL[seccion]) || "/panel";
  redirect(typeof error === "string" ? `${destino}?error=${encodeURIComponent(error)}` : destino);
}
