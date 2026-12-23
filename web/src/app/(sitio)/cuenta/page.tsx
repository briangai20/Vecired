import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Estrellas } from "@/components/insignias";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonEnviar } from "@/components/boton-enviar";
import { reactivarComercio } from "./acciones";
import { BorrarCuenta } from "./borrar-cuenta";
import { AvisosMail } from "./avisos-mail";
import { CambiarAcceso } from "./cambiar-acceso";
import { FormPerfil } from "./form-perfil";
import { FotoEditable } from "./foto-editable";

export const metadata: Metadata = { title: "Mi perfil" };

export default function PaginaCuenta({ searchParams }: PageProps<"/cuenta">) {
  return (
    <Suspense fallback={<div className="tarjeta mx-auto h-72 max-w-3xl animate-pulse rounded-3xl" />}>
      <Cuenta searchParams={searchParams} />
    </Suspense>
  );
}

const fecha = (f: string) =>
  new Intl.DateTimeFormat("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long", year: "numeric" }).format(new Date(f));

async function Cuenta({ searchParams }: Pick<PageProps<"/cuenta">, "searchParams">) {
  const { mail, error } = await searchParams;
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?siguiente=/cuenta");

  const supabase = await supabaseServidor();
  const [{ data: perfil }, { data: auth }, { count: reservas }, { count: retiradas }, { data: resenas }, { data: comercio }] = await Promise.all([
    supabase.from("perfiles").select("*").eq("id", usuario.id).maybeSingle(),
    supabase.auth.getUser(),
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comprador_id", usuario.id),
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comprador_id", usuario.id).eq("estado", "retirada"),
    supabase
      .from("resenas")
      .select("id, estrellas, texto, creada_en, comercio:comercios(id, nombre)")
      .eq("autor_id", usuario.id)
      .order("creada_en", { ascending: false }),
    supabase.from("comercios").select("id, nombre, aprobado, dado_de_baja_en").eq("dueno_id", usuario.id).order("id").limit(1).maybeSingle(),
  ]);
  const meta = auth.user?.user_metadata ?? {};

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {typeof error === "string" ? (
        <p role="alert" className="rounded-2xl border border-naranja bg-naranja/15 p-4 text-sm">
          {error}
        </p>
      ) : mail === "vencido" ? (
        <p role="alert" className="rounded-2xl border border-naranja bg-naranja/15 p-4 text-sm">
          Ese link para confirmar el mail venció o ya se usó. Si el mail de abajo no es el nuevo, pedí el cambio otra vez.
        </p>
      ) : mail === "1" && !auth.user?.new_email ? (
        <p role="status" className="tarjeta rounded-2xl p-4 text-sm">
          ✔ Listo: ahora entrás a VeciRed con {auth.user?.email}.
        </p>
      ) : null}
      <section className="tarjeta rounded-3xl p-6">
        <h1 className="text-2xl font-bold">Mi perfil</h1>
        <div className="mt-6 grid gap-6 sm:grid-cols-[auto_1fr]">
          <FotoEditable usuarioId={usuario.id} inicial={perfil?.foto_url ?? null} nombre={usuario.nombre} />
          <FormPerfil nombre={perfil?.nombre ?? usuario.nombre} telefono={perfil?.telefono ?? null} />
        </div>
        <p className="mt-4 text-xs text-white/70">Tu foto y tu nombre (solo el apellido abreviado) se ven en las reseñas que escribís.</p>
      </section>

      <section id="acceso" className="tarjeta scroll-mt-28 rounded-3xl p-6">
        <h2 className="titulo-seccion">🔑 Mail y contraseña</h2>
        <CambiarAcceso email={auth.user?.email ?? usuario.email} pendiente={auth.user?.new_email || null} />
      </section>

      {comercio?.dado_de_baja_en ? (
        <section className="tarjeta rounded-3xl border-naranja-vivo/60 p-6">
          <h2 className="titulo-seccion">🏪 {comercio.nombre} está dado de baja</h2>
          <p className="mt-1 text-sm text-white/80">Nadie lo ve en VeciRed, pero guardamos sus productos y datos. Cuando quieras, lo volvés a publicar.</p>
          <form action={reactivarComercio} className="mt-4">
            <BotonEnviar enviando="Reactivando…" className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
              Reactivar mi comercio
            </BotonEnviar>
          </form>
        </section>
      ) : null}

      <section className="tarjeta rounded-3xl p-6">
        <h2 className="titulo-seccion">✉️ Avisos por mail</h2>
        <div className="mt-3">
          <AvisosMail inicial={perfil?.avisos_mail ?? "importantes"} comerciante={usuario.rol === "comerciante"} />
        </div>
      </section>

      <section className="tarjeta rounded-3xl p-6">
        <h2 className="text-lg font-semibold">Datos de la cuenta</h2>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-white/70">Tipo de cuenta</dt>
          <dd>{usuario.rol === "comerciante" ? "Comerciante (tengo un comercio)" : "Comprador"}</dd>
          {comercio && !comercio.dado_de_baja_en ? (
            <>
              <dt className="text-white/70">Mi comercio</dt>
              <dd>
                <Link href="/panel" className="underline">
                  {comercio.nombre}
                </Link>
                {comercio.aprobado ? " · Publicado" : " · En revisión"} ·{" "}
                <Link href="/panel/comercio" className="underline">
                  Cambiar sus datos
                </Link>
              </dd>
            </>
          ) : null}
          {perfil?.creado_en ? (
            <>
              <dt className="text-white/70">En VeciRed desde</dt>
              <dd>{fecha(perfil.creado_en)}</dd>
            </>
          ) : null}
          {typeof meta.acepto_terminos_en === "string" ? (
            <>
              <dt className="text-white/70">Términos aceptados</dt>
              <dd>
                {fecha(meta.acepto_terminos_en)}
                {typeof meta.acepto_terminos === "string" ? ` (versión ${meta.acepto_terminos})` : ""} ·{" "}
                <Link href="/terminos" className="underline">
                  Ver términos
                </Link>
              </dd>
            </>
          ) : null}
          <dt className="text-white/70">Reservas</dt>
          <dd>
            {reservas ?? 0} en total · {retiradas ?? 0} retiradas ·{" "}
            <Link href="/reservas" className="underline">
              Ver mis reservas
            </Link>
          </dd>
        </dl>
      </section>

      <section className="tarjeta rounded-3xl p-6">
        <h2 className="text-lg font-semibold">Mis reseñas ({resenas?.length ?? 0})</h2>
        {resenas?.length ? (
          <ul className="mt-3 space-y-3">
            {resenas.map((r) => (
              <li key={r.id} className="rounded-2xl border border-white/20 p-4 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {r.comercio ? (
                    <Link href={`/comercio/${r.comercio.id}`} className="font-semibold underline">
                      {r.comercio.nombre}
                    </Link>
                  ) : (
                    <span className="font-semibold">Comercio</span>
                  )}
                  <span className="text-xs text-white/70">{fecha(r.creada_en)}</span>
                </div>
                <div className="mt-1">
                  <Estrellas valor={r.estrellas} />
                </div>
                {r.texto ? <p className="mt-2">{r.texto}</p> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-white/80">Todavía no escribiste reseñas. Podés dejar una después de retirar un pedido.</p>
        )}
      </section>

      <section className="tarjeta rounded-3xl p-6">
        <h2 className="text-lg font-semibold">Borrar mi cuenta</h2>
        <BorrarCuenta comerciante={usuario.rol === "comerciante"} />
      </section>
    </div>
  );
}
