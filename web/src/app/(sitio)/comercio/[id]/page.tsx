import { nombreRubro } from "@/lib/rubros";
import type { Metadata } from "next";
import Link from "next/link";
import { MEDIOS_PARA_ELEGIR } from "@/lib/panel/gestion";
import { Compartir } from "@/components/compartir";
import { ComoLlegar } from "@/components/como-llegar";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FotoPerfil } from "@/components/foto-perfil";
import { FotoProducto } from "@/components/foto-producto";
import { LogoComercio } from "@/components/logo-comercio";
import { Favorito } from "@/components/favorito";
import { TarjetaProductoCargando } from "@/components/tarjeta-producto";
import { Abierto, Estrellas, Stock, Verificado } from "@/components/insignias";
import { MapaComercios } from "@/components/mapa-comercios";
import { RegistrarVista } from "@/components/registrar-vista";
import { AvisoCierres } from "@/components/aviso-cierres";
import { abiertoAhora, textoDemora, fechaAR, disponibilidad, horario, nota, plata, promedio } from "@/lib/formato";
import { supabasePublico } from "@/lib/supabase/publico";
import { SITIO, vistaPrevia } from "@/lib/sitio";
import { enlaceWhatsapp } from "@/lib/whatsapp";
import type { Tabla } from "@/lib/supabase/tipos";
import { paginado } from "@/lib/supabase/todas";
import { leerOrden } from "@/lib/orden-catalogo";
import { OtrosLocales } from "./otros-locales";
import { Catalogo, type ItemCatalogo } from "./catalogo";

type Props = PageProps<"/comercio/[id]">;

// Título, descripción y vista previa al compartir el link del comercio o al
// aparecer en Google.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const comercioId = Number((await params).id);
  if (!Number.isInteger(comercioId) || comercioId <= 0) return {};
  const { data: c } = await supabasePublico()
    .from("comercios")
    .select("nombre, rubro, direccion, logo_url")
    .eq("id", comercioId)
    .eq("aprobado", true)
    .maybeSingle();
  if (!c) return { title: "Comercio no encontrado" };
  const titulo = `${c.nombre}: ${nombreRubro(c.rubro)} en ${c.direccion}`;
  const descripcion = `${nombreRubro(c.rubro)} en ${c.direccion}. Mirá sus productos con precio y stock, reservalos en VeciRed y retiralos en el local.`;
  return {
    title: titulo,
    description: descripcion,
    alternates: { canonical: `/comercio/${comercioId}` },
    // La tarjeta lleva el nombre, el rubro, la dirección y el logo (el logo solo queda chico y sin datos).
    openGraph: vistaPrevia({ titulo: c.nombre, descripcion, ruta: `/comercio/${comercioId}`, tarjeta: `/vista/comercio/${comercioId}`, alt: c.nombre }),
  };
}

export default function PaginaComercio({ params, searchParams }: Props) {
  return (
    <div className="tarjeta rounded-3xl p-5">
      <Suspense fallback={<ComercioCargando />}>
        <Comercio params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Comercio({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { id } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const comercioId = Number(id);
  if (!Number.isInteger(comercioId) || comercioId <= 0) notFound();

  const db = supabasePublico();
  const [{ data: c }, { data: productos }, { data: resenas }, { data: franjas }] = await Promise.all([
    db.from("comercios").select("*").eq("id", comercioId).eq("aprobado", true).maybeSingle(),
    paginado((d, h) => db.from("productos").select("*").eq("comercio_id", comercioId).eq("activo", true).order("nombre").order("id").range(d, h)),
    db.from("resenas").select("estrellas, texto, autor_nombre, autor_foto_url, creada_en, respuesta").eq("comercio_id", comercioId).order("creada_en", { ascending: false }),
    db.from("horarios").select("*").eq("comercio_id", comercioId),
  ]);
  if (!c) notFound();

  const ahora = new Date();
  const [{ data: cierres }, { data: demora }] = await Promise.all([
    db.rpc("dias_cerrados", { p_comercio: c.id, p_desde: fechaAR(ahora), p_hasta: fechaAR(ahora, 21) }),
    // Cuánto suele tardar en responder una reserva (null si no hay suficientes o tarda más de una hora).
    db.rpc("tiempo_de_respuesta", { p_comercio: c.id }),
  ]);
  const cerrados = (cierres ?? []).map((x) => x.fecha);
  // Los otros locales del mismo dueño, solo si eligió mostrarlos juntos.
  const { data: hermanos } = c.mostrar_sucursales
    ? await db.from("comercios").select("id, nombre, direccion, horarios(*)").eq("dueno_id", c.dueno_id).eq("mostrar_sucursales", true).eq("aprobado", true).is("dado_de_baja_en", null).neq("id", c.id).order("id")
    : { data: null };
  const otrosLocales = await Promise.all(
    (hermanos ?? []).map(async ({ horarios, ...l }) => {
      const { data: hoy } = await db.rpc("dias_cerrados", { p_comercio: l.id, p_desde: fechaAR(ahora), p_hasta: fechaAR(ahora) });
      return { ...l, abierto: abiertoAhora(horarios, ahora, (hoy ?? []).map((x) => x.fecha)) };
    }),
  );
  const prom = promedio((resenas ?? []).map((r) => r.estrellas));
  // Los productos con el mismo "grupo" se muestran como una tarjeta con variantes.
  const grupos = new Map<string, Tabla<"productos">[]>();
  for (const p of productos ?? []) {
    const k = p.grupo || `#${p.id}`;
    grupos.set(k, [...(grupos.get(k) ?? []), p]);
  }
  // El buscador filtra en el navegador; cada tarjeta lleva el texto donde buscar.
  const items: ItemCatalogo[] = [...grupos].map(([clave, lista]) => ({
    clave,
    texto: lista.flatMap((p) => [p.nombre, p.descripcion, p.marca, p.grupo]).filter(Boolean).join(" "),
    // En un grupo de variantes, el precio es el "Desde" que muestra la tarjeta.
    precio: lista.reduce<number | null>((m, p) => (p.precio == null ? m : m == null ? p.precio : Math.min(m, p.precio)), null),
    hay: lista.some((p) => disponibilidad(p, ahora).sePuede),
    tarjeta: lista.length > 1 ? <TarjetaGrupo lista={lista} /> : <TarjetaProducto p={lista[0]} ahora={ahora} />,
  }));

  // Datos del comercio en el formato que entiende Google (ficha de negocio local).
  const fichaGoogle = {
    "@context": "https://schema.org",
    "@type": "Store",
    name: c.nombre,
    url: `${SITIO}/comercio/${c.id}`,
    address: { "@type": "PostalAddress", streetAddress: c.direccion, addressCountry: "AR" },
    ...(c.lat != null && c.lng != null ? { geo: { "@type": "GeoCoordinates", latitude: c.lat, longitude: c.lng } } : {}),
    ...(c.logo_url ? { image: c.logo_url } : {}),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(fichaGoogle).replace(/</g, "\\u003c") }} />
      <RegistrarVista comercioId={c.id} />
      <Link href="/" className="text-sm text-white/80 transition hover:text-white">
        ‹ Volver a la búsqueda
      </Link>
      <div className="mt-3 flex items-center gap-3">
        <LogoComercio url={c.logo_url} nombre={c.nombre} className="h-16 w-16 text-lg" />
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <h1 className="text-xl font-bold break-words">{c.nombre}</h1>
          <Abierto abierto={abiertoAhora(franjas ?? [], ahora, cerrados)} />
          <Verificado />
        </div>
        <div className="ml-auto flex shrink-0 gap-2">
          <Compartir ruta={`/comercio/${c.id}`} titulo={c.nombre} texto={`Mirá ${c.nombre} en VeciRed:`} />
          <Suspense fallback={<span className="h-10 w-10 shrink-0" />}>
            <Favorito tipo="comercio" id={c.id} />
          </Suspense>
        </div>
      </div>
      <p className="mt-1 text-sm text-white/80">
        {nombreRubro(c.rubro)} · {c.direccion} · Horario {horario(franjas ?? [])}
      </p>
      <AvisoCierres cierres={cierres ?? []} ahora={ahora} />
      <div className="mt-2 flex items-center gap-2 text-xs text-white/80">
        <Estrellas valor={prom} />
        <span>{nota(prom) ?? "Sin reseñas"}</span>
        {resenas?.length ? <span>({resenas.length})</span> : null}
      </div>
      {demora ? (
        <p className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-white/25 px-2.5 py-1 text-xs text-white/90" title="Lo que tarda en responder una reserva con el local abierto">
          ⚡ {textoDemora(demora)}
        </p>
      ) : null}

      {c.descripcion ? <p className="mt-3 max-w-[70ch] text-sm break-words">{c.descripcion}</p> : null}
      {c.medios_pago?.length ? (
        <p className="mt-2 text-sm text-white/85">
          <b>En el local pagás con:</b> {MEDIOS_PARA_ELEGIR.filter((m) => c.medios_pago.includes(m.v)).map((m) => m.t).join(", ")}
        </p>
      ) : null}
      {c.instagram ? (
        <a href={`https://www.instagram.com/${c.instagram}/`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm break-all text-white/85 underline hover:text-white">
          Instagram: @{c.instagram}
        </a>
      ) : null}

      {c.lat != null && c.lng != null ? (
        <div className="mt-4">
          <MapaComercios
            centro={{ lat: c.lat, lng: c.lng }}
            seleccionado={c.id}
            comercios={[{ id: c.id, nombre: c.nombre, rubro: c.rubro, direccion: c.direccion, lat: c.lat, lng: c.lng, logo_url: c.logo_url }]}
            className="h-56"
          />
          <ComoLlegar lat={c.lat} lng={c.lng} className="mt-2 inline-block text-sm text-white/85 underline hover:text-white" />
          {enlaceWhatsapp(c.whatsapp) ? (
            <a
              href={enlaceWhatsapp(c.whatsapp, `Hola, los encontré en VeciRed. Quería hacerles una consulta.`)!}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2 ml-4 inline-block text-sm text-white/85 underline hover:text-white"
            >
              Consultar por WhatsApp
            </a>
          ) : null}
        </div>
      ) : null}

      <OtrosLocales locales={otrosLocales} />

      <Catalogo comercio={c.nombre} items={items} inicial={q} ordenInicial={leerOrden(sp.orden)} stockInicial={sp.stock === "1"} />

      {resenas?.length ? (
        <section id="resenas" className="mt-10 scroll-mt-24">
          <h2 className="titulo-seccion">⭐ Reseñas</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-2">
            {resenas.slice(0, 6).map((r, i) => (
              <article key={i} className="rounded-2xl border border-white/20 p-4">
                <div className="flex items-center gap-3">
                  <FotoPerfil url={r.autor_foto_url} nombre={r.autor_nombre} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{r.autor_nombre}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Estrellas valor={r.estrellas} />
                      <span className="text-xs text-white/70">{new Date(r.creada_en).toLocaleDateString("es-AR")}</span>
                    </div>
                  </div>
                </div>
                {r.texto ? <p className="mt-3 text-sm">{r.texto}</p> : null}
                {r.respuesta ? (
                  <div className="mt-3 rounded-xl border-l-2 border-naranja-vivo bg-white/5 p-3 text-sm">
                    <p className="text-xs font-semibold text-white/80">Respuesta de {c.nombre}</p>
                    <p className="mt-1">{r.respuesta}</p>
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

function TarjetaProducto({ p, ahora }: { p: Tabla<"productos">; ahora: Date }) {
  const d = disponibilidad(p, ahora);
  return (
    <Link href={`/producto/${p.id}`} className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-white/20 transition hover:-translate-y-0.5 hover:border-white/60">
      <div className="relative aspect-square overflow-hidden bg-marino-claro sm:aspect-[4/3]">
        <FotoProducto url={p.foto_url} nombre={p.nombre} sizes="(min-width: 1280px) 33vw, 50vw" />
        <span className="absolute top-2 left-2 sm:top-3 sm:left-3">
          <Stock d={d} />
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {p.marca ? <p className="text-[11px] tracking-wider text-white/70 uppercase">{p.marca}</p> : null}
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold sm:text-base">{p.nombre}</h3>
        <p className="mt-1 line-clamp-2 hidden min-h-10 text-xs text-white/75 sm:block">{p.descripcion}</p>
        <p className="mt-auto pt-2 text-lg font-black sm:pt-3 sm:text-xl">{plata(p.precio) + (p.precio == null ? "" : (d.por ?? ""))}</p>
        <span className="boton mt-3 block w-full rounded-xl px-2 py-2 text-center text-xs font-semibold sm:mt-4 sm:px-4 sm:py-2.5 sm:text-sm">
          {!d.sePuede ? d.texto : d.por ? "Ver" : "Ver y reservar"}
        </span>
      </div>
    </Link>
  );
}

function TarjetaGrupo({ lista }: { lista: Tabla<"productos">[] }) {
  const primero = lista[0];
  const precios = lista.map((p) => p.precio).filter((v): v is number => v != null);
  const desde = precios.length ? Math.min(...precios) : null;
  const marcas = [...new Set(lista.map((p) => p.marca).filter(Boolean))];
  const conFoto = lista.find((p) => p.foto_url) ?? primero;
  return (
    <Link href={`/producto/${primero.id}`} className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-white/20 transition hover:-translate-y-0.5 hover:border-white/60">
      <div className="relative aspect-square overflow-hidden bg-marino-claro sm:aspect-[4/3]">
        <FotoProducto url={conFoto.foto_url} nombre={primero.grupo ?? primero.nombre} sizes="(min-width: 1280px) 33vw, 50vw" />
        <span className="absolute top-2 left-2 rounded-full border border-white bg-marino px-2.5 py-0.5 text-[11px] font-semibold sm:top-3 sm:left-3">
          {lista.length} variantes
        </span>
      </div>
      <div className="flex flex-1 flex-col p-3 sm:p-4">
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold sm:text-base">{primero.grupo}</h3>
        <p className="mt-1 line-clamp-2 hidden min-h-10 text-xs text-white/75 sm:block">{marcas.length ? marcas.join(" · ") : "Varias opciones"}</p>
        <p className="mt-auto pt-2 text-lg font-black sm:pt-3 sm:text-xl">
          {desde != null ? <span className="block text-xs font-normal text-white/80 sm:mr-1 sm:inline">Desde</span> : null}
          {plata(desde)}
        </p>
        <span className="boton mt-3 block w-full rounded-xl px-2 py-2 text-center text-xs font-semibold sm:mt-4 sm:px-4 sm:py-2.5 sm:text-sm">Elegir variante</span>
      </div>
    </Link>
  );
}

// Esqueleto mientras carga: logo, nombre, mapa y productos, en gris.
function ComercioCargando() {
  return (
    <div aria-label="Cargando el comercio…">
      <div className="h-4 w-36 animate-pulse rounded bg-white/10" />
      <div className="mt-4 flex items-center gap-3">
        <div className="h-16 w-16 animate-pulse rounded-2xl bg-white/10" />
        <div className="flex-1 space-y-2">
          <div className="h-6 w-1/2 animate-pulse rounded bg-white/10" />
          <div className="h-3 w-2/3 animate-pulse rounded bg-white/10" />
        </div>
      </div>
      <div className="mt-6 h-56 animate-pulse rounded-2xl bg-white/10" />
      <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <TarjetaProductoCargando key={i} />
        ))}
      </div>
    </div>
  );
}
