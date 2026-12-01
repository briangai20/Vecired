import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { fechaAR } from "@/lib/formato";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { reactivarComercio } from "@/app/(sitio)/cuenta/acciones";
import { MotivoBaja } from "./motivo-baja";
import { agregarCierre, borrarCierre, darDeBajaComercio } from "./acciones";

const fechaCorta = (f: string) => `${Number(f.slice(8))}/${Number(f.slice(5, 7))}`;

// El panel se divide en pestañas (?seccion=): lo del día a día (reservas)
// queda separado de la configuración del comercio.
const SECCIONES = { reservas: "Reservas", mostrador: "Mostrador", productos: "Productos", preguntas: "Preguntas", ofertas: "Ofertas", resenas: "Reseñas", configuracion: "Configuración del comercio" } as const;
type Seccion = keyof typeof SECCIONES;
import { FormComercio } from "./form-comercio";
import { SeccionReservas } from "./seccion-reservas";
import { SeccionProductos } from "./seccion-productos";
import { SeccionPreguntas } from "./seccion-preguntas";
import { SeccionOfertas } from "./seccion-ofertas";
import { SeccionResenas } from "./seccion-resenas";
import { Mostrador, type VentaHoy } from "@/components/gestion/mostrador";
import { LogoComercio } from "@/components/logo-comercio";
import { BotonEnviar } from "@/components/boton-enviar";
import { numeroWhatsapp } from "@/lib/whatsapp";

export const metadata: Metadata = { title: "Panel del comerciante" };

export default function PaginaComerciante({ searchParams }: PageProps<"/comerciante">) {
  return (
    <Suspense fallback={<div className="tarjeta h-96 animate-pulse rounded-3xl" />}>
      <Panel searchParams={searchParams} />
    </Suspense>
  );
}



async function Panel({ searchParams }: Pick<PageProps<"/comerciante">, "searchParams">) {
  const usuario = await usuarioActual();
  const { error: errorAccion, seccion: seccionParam } = await searchParams;
  const seccion: Seccion = typeof seccionParam === "string" && seccionParam in SECCIONES ? (seccionParam as Seccion) : "reservas";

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
        <h1 className="text-xl font-bold">Tu cuenta es de comprador</h1>
        <p className="mt-2 text-sm text-white/85">
          Para publicar un comercio necesitás una cuenta de comerciante. Salí y creá una nueva con otro mail, o escribinos para cambiar la tuya.
        </p>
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

  const ahora = new Date();
  const [{ data: productos }, { data: reservas }, { data: stats }, { data: statsSemana }, { data: franjas }, { data: cierres }, { data: feriados }, { data: verificacion }, { data: resenas }, { data: preguntas }, { data: avisosMensajes }] = await Promise.all([
    supabase.from("productos").select("*").eq("comercio_id", comercio.id).order("nombre"),
    supabase
      .from("reservas")
      .select("*, comprador:perfiles!reservas_comprador_id_fkey(nombre, telefono, foto_url), alternativas:reserva_alternativas(producto:productos(nombre)), mensajes(id, autor_id, texto, creado_en)")
      .eq("comercio_id", comercio.id)
      .order("creada_en", { ascending: false })
      .limit(30),
    // Desde siempre (no se borran) y, aparte, lo de los últimos 7 días.
    supabase.rpc("estadisticas_comercio", { p_comercio: comercio.id, p_desde: "2000-01-01T00:00:00Z" }),
    supabase.rpc("estadisticas_comercio", { p_comercio: comercio.id }),
    supabase.from("horarios").select("*").eq("comercio_id", comercio.id),
    supabase.from("cierres").select("*").eq("comercio_id", comercio.id).gte("hasta", fechaAR(ahora)).order("desde"),
    supabase.from("feriados").select("*").neq("tipo", "puente").gte("fecha", fechaAR(ahora)).lte("fecha", fechaAR(ahora, 90)).order("fecha"),
    supabase.from("verificaciones_comercio").select("*").eq("comercio_id", comercio.id).maybeSingle(),
    supabase
      .from("resenas")
      .select("id, estrellas, texto, autor_nombre, autor_foto_url, creada_en, respuesta, respuesta_borrada_en")
      .eq("comercio_id", comercio.id)
      .order("creada_en", { ascending: false })
      .limit(50),
    supabase
      .from("preguntas")
      .select("id, texto, creada_en, respuesta, respuesta_borrada_en, producto:productos(id, nombre)")
      .eq("comercio_id", comercio.id)
      .order("creada_en", { ascending: false })
      .limit(100),
    // Mensajes de clientes sin leer: un aviso "Mensaje de…" por mensaje.
    supabase
      .from("notificaciones")
      .select("enlace")
      .eq("usuario_id", usuario.id)
      .is("leida_en", null)
      .like("titulo", "Mensaje de %")
      .limit(200),
  ]);
  const mensajesSinLeer = new Map<number, number>();
  for (const a of avisosMensajes ?? []) {
    const id = Number(/#reserva-(\d+)$/.exec(a.enlace ?? "")?.[1]);
    if (id) mensajesSinLeer.set(id, (mensajesSinLeer.get(id) ?? 0) + 1);
  }
  const sinResponder = (resenas ?? []).filter((r) => !r.respuesta && !r.respuesta_borrada_en).length;
  // Primero las que esperan respuesta.
  const cerrada = (q: { respuesta: string | null; respuesta_borrada_en: string | null }) => !!q.respuesta || !!q.respuesta_borrada_en;
  const listaPreguntas = [...(preguntas ?? [])].sort((a, b) => Number(cerrada(a)) - Number(cerrada(b)));
  const preguntasSinResponder = listaPreguntas.filter((q) => !cerrada(q)).length;
  // Solo lo que necesita la sección abierta: ventas de hoy (Mostrador) e historial de stock (Productos).
  const [ventasHoy] = await Promise.all([
    seccion === "mostrador"
      ? supabase
          .from("ventas")
          .select("id, numero, total, medio_pago, creada_en, anulada_en, venta_items(nombre, cantidad)")
          .eq("comercio_id", comercio.id)
          .gte("creada_en", `${fechaAR(ahora)}T00:00:00-03:00`)
          .order("creada_en", { ascending: false })
          .limit(200)
          .then((x) => x.data ?? [])
      : Promise.resolve([]),
  ]);
  const horaAR = (f: string, conFecha = false) =>
    new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...(conFecha ? { day: "numeric", month: "numeric" } : {}), hour: "2-digit", minute: "2-digit" });

  const s = stats?.[0];
  const semana = statsSemana?.[0];
  const enCurso = (e: string) => e === "pendiente" || e === "alternativa" || e === "aceptada";
  const abiertas = (reservas ?? []).filter((r) => enCurso(r.estado));
  // Las reservas del mismo pedido del carrito van juntas en una tarjeta.
  const grupos: (typeof abiertas)[] = [];
  for (const r of [...abiertas].sort((x, y) => x.id - y.id)) {
    const g = r.pedido ? grupos.find((x) => x[0].pedido === r.pedido) : undefined;
    if (g) g.push(r);
    else grupos.push([r]);
  }
  grupos.sort((x, y) => y[0].id - x[0].id);
  const totalMensajesSinLeer = abiertas.reduce((n, r) => n + (mensajesSinLeer.get(r.id) ?? 0), 0);


  return (
    <div className="space-y-6">
      {typeof errorAccion === "string" ? (
        <p role="alert" className="rounded-2xl border border-naranja bg-naranja/15 p-4 text-sm">
          {errorAccion}
        </p>
      ) : null}
      {!comercio.aprobado && comercio.motivo_rechazo ? (
        <div role="alert" className="rounded-2xl border border-naranja bg-naranja/15 p-4 text-sm">
          <p className="font-semibold">Todavía no pudimos publicar tu comercio.</p>
          <p className="mt-1">{comercio.motivo_rechazo}</p>
          <p className="mt-2">
            Corregilo en los datos del comercio y guardá: lo volvemos a revisar.
          </p>
          <Link href="/comerciante?seccion=configuracion#datos" className="mt-3 inline-block rounded-lg border border-white/30 px-3 py-1.5 text-xs font-medium transition hover:border-white/60 hover:bg-white/10">
            Ir a los datos del comercio
          </Link>
        </div>
      ) : !comercio.aprobado ? (
        <p className="rounded-2xl border border-naranja bg-naranja/10 p-4 text-sm">
          <span className="font-semibold">Tu comercio está en revisión.</span> Mientras tanto podés cargar productos; los vecinos lo van a ver cuando lo publiquemos.
        </p>
      ) : null}
      {!numeroWhatsapp(comercio.whatsapp) ? (
        <p role="alert" className="rounded-2xl border border-naranja bg-naranja/10 p-4 text-sm">
          <span className="font-semibold">Falta tu WhatsApp.</span> Sin él, los vecinos no pueden consultarte antes de reservar.
          <Link href="/comerciante?seccion=configuracion#datos" className="mt-3 block w-fit rounded-lg border border-white/30 px-3 py-1.5 text-xs font-medium transition hover:border-white/60 hover:bg-white/10">
            Cargalo en la configuración del comercio
          </Link>
        </p>
      ) : null}

      <div className="tarjeta rounded-3xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <LogoComercio url={comercio.logo_url} nombre={comercio.nombre} className="h-14 w-14 text-base" />
            <div className="min-w-0">
            <h1 className="text-2xl font-bold break-words">Panel de {comercio.nombre}</h1>
            <p className="text-sm text-white/80">
              {productos?.length ?? 0} productos · {comercio.direccion}
            </p>
            </div>
          </div>
          {comercio.aprobado ? (
            <Link href={`/comercio/${comercio.id}`} className="rounded-xl border border-white/40 px-4 py-2 text-sm hover:bg-white/10">
              Ver como cliente
            </Link>
          ) : null}
        </div>
        <div className="mt-6 grid gap-3 sm:grid-cols-4">
          {/* Totales desde que empezó (no se borran); abajo, lo de la última semana. */}
          {(
            [
              ["Vistas", s?.total_vistas ?? 0, semana?.total_vistas ?? 0],
              ["Reservas", s?.total_reservas ?? 0, semana?.total_reservas ?? 0],
              ["Retiradas", s?.total_retiradas ?? 0, semana?.total_retiradas ?? 0],
              ["Valoración", s?.promedio_estrellas ? `${String(s.promedio_estrellas).replace(".", ",")} (${s.total_resenas})` : "Sin reseñas", null],
            ] as const
          ).map(([t, v, ultimos]) => (
            <div key={t} className="border-l-2 border-naranja-vivo/70 py-1 pl-3">
              <p className="text-xs text-white/75">{t}</p>
              <p className="mt-1 text-2xl font-black">{typeof v === "number" ? v.toLocaleString("es-AR") : v}</p>
              {ultimos != null ? <p className="text-[11px] text-white/65">+{ultimos.toLocaleString("es-AR")} esta semana</p> : null}
            </div>
          ))}
        </div>
        <Link
          href="/comerciante/estadisticas"
          className="mt-4 inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/15 active:bg-naranja/70"
        >
          📊 Ver estadísticas completas <span aria-hidden>›</span>
        </Link>
        <Link
          href="/panel"
          className="mt-4 ml-2 inline-flex items-center gap-2 rounded-xl border border-naranja-vivo/60 px-4 py-2.5 text-sm font-semibold transition hover:bg-naranja/20"
        >
          ✨ Probar el panel nuevo <span aria-hidden>›</span>
        </Link>
        <nav className="mt-6 grid grid-cols-2 gap-1 sm:grid-cols-4 lg:grid-cols-7" aria-label="Secciones del panel">
          {(Object.keys(SECCIONES) as Seccion[]).map((k) => {
            const pendientes =
              k === "reservas" ? abiertas.filter((r) => r.estado === "pendiente").length : k === "resenas" ? sinResponder : k === "preguntas" ? preguntasSinResponder : 0;
            return (
              <Link
                key={k}
                href={`/comerciante?seccion=${k}`}
                scroll={false}
                aria-current={k === seccion ? "page" : undefined}
                className={`flex items-center justify-center gap-2 rounded-xl px-2 py-2.5 text-center text-sm font-medium leading-tight transition  ${k === seccion ? "text-naranja-vivo underline decoration-2 underline-offset-8" : "text-white/85 hover:text-naranja-vivo active:text-naranja-vivo"}`}
              >
                {k === "configuracion" ? (
                  <>
                    <span className="sm:hidden">Configuración</span>
                    <span className="hidden sm:inline">{SECCIONES[k]}</span>
                  </>
                ) : (
                  SECCIONES[k]
                )}
                {pendientes ? (
                  <span className="grid h-5 min-w-5 place-items-center rounded-full bg-naranja px-1.5 text-[11px] font-bold text-white" aria-label={`${pendientes} para responder`}>
                    {pendientes}
                  </span>
                ) : k === "productos" ? (
                  <span className="text-xs opacity-70">({productos?.length ?? 0})</span>
                ) : null}
                {k === "reservas" && totalMensajesSinLeer ? (
                  <span
                    className="grid h-5 min-w-5 place-items-center rounded-full bg-naranja px-1.5 text-[11px] font-bold text-white"
                    aria-label={`${totalMensajesSinLeer} mensajes sin leer`}
                    title={`${totalMensajesSinLeer} mensajes sin leer`}
                  >
                    💬 {totalMensajesSinLeer}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>
      </div>

      {seccion === "reservas" ? (
      <section id="reservas" className="tarjeta rounded-3xl p-6">
        <SeccionReservas comercio={comercio} usuarioId={usuario.id} />
      </section>
      ) : null}

      {seccion === "mostrador" ? (
      <section id="mostrador" className="tarjeta rounded-3xl p-6">
        <h2 className="titulo-seccion">🧾 Venta de mostrador</h2>
        <p className="info mt-2 text-sm">
          Registrá lo que vendés en el local: baja el mismo stock que las reservas de VeciRed, así los vecinos siempre ven lo que hay. Funciona con la pistola lectora de códigos de barras.
        </p>
        <div className="mt-4">
          <Mostrador
            comercioId={comercio.id}
            productos={(productos ?? []).map((p) => ({
              id: p.id,
              nombre: p.nombre,
              precio: p.precio,
              stock: p.stock,
              exacto: p.modo === "exacto",
              codigo: p.codigo,
              texto: [p.nombre, p.marca, p.codigo, p.grupo, p.medida, p.material].filter(Boolean).join(" "),
              activo: p.activo,
            }))}
            ventasHoy={ventasHoy.map(
              (v): VentaHoy => ({
                id: v.id,
                numero: v.numero,
                total: Number(v.total),
                medio: v.medio_pago,
                hora: horaAR(v.creada_en),
                anulada: !!v.anulada_en,
                detalle: (v.venta_items ?? []).map((i) => `${i.cantidad} × ${i.nombre}`).join(", "),
              }),
            )}
          />
        </div>
      </section>
      ) : null}

      {seccion === "productos" ? (
      <section id="productos" className="tarjeta rounded-3xl p-6">
        <SeccionProductos comercio={comercio} usuarioId={usuario.id} />
      </section>
      ) : null}

      {seccion === "preguntas" ? (
      <section id="preguntas" className="tarjeta rounded-3xl p-6">
        <SeccionPreguntas comercio={comercio} />
      </section>
      ) : null}

      {seccion === "ofertas" ? (
      <section id="ofertas" className="tarjeta rounded-3xl p-6">
        <SeccionOfertas comercio={comercio} />
      </section>
      ) : null}

      {seccion === "resenas" ? (
      <section id="resenas" className="tarjeta rounded-3xl p-6">
        <SeccionResenas comercio={comercio} />
      </section>
      ) : null}

      {seccion === "configuracion" ? (
      <>
      <section id="datos" className="tarjeta rounded-3xl p-6">
        <h2 className="titulo-seccion mb-1">🏪 Datos del comercio</h2>
        <p className="info mt-2 mb-4 text-sm">Nombre, dirección, WhatsApp, logo, verificación, horario de atención y ubicación en el mapa.</p>
        <FormComercio comercio={comercio} zonas={zonas ?? []} franjas={franjas ?? []} verificacion={verificacion} />
      </section>

      <section id="cierres" className="tarjeta rounded-3xl p-6">
        <h2 className="titulo-seccion">📅 Días que cerrás</h2>
        <p className="info mt-2 text-sm">
          Vacaciones, inventario o cualquier día que no abras. Esos días figurás cerrado y las reservas esperan a que vuelvas a abrir.
        </p>
        {(cierres ?? []).length ? (
          <ul className="mt-3 space-y-2">
            {(cierres ?? []).map((ci) => (
              <li key={ci.id} className="flex items-center justify-between gap-3 border-b border-white/10 py-2 text-sm">
                <span>
                  {fechaCorta(ci.desde)}
                  {ci.hasta !== ci.desde ? ` al ${fechaCorta(ci.hasta)}` : ""}
                  {ci.motivo ? ` · ${ci.motivo}` : ""}
                </span>
                <form action={borrarCierre}>
                  <input type="hidden" name="id" value={ci.id} />
                  <BotonEnviar enviando="Quitando…" className="rounded-lg border border-white/30 px-3 py-1.5 text-xs font-medium transition hover:border-white/60 hover:bg-white/10">
                    Quitar
                  </BotonEnviar>
                </form>
              </li>
            ))}
          </ul>
        ) : null}
        <form action={agregarCierre} className="mt-4 grid gap-3 sm:grid-cols-4">
          <input type="hidden" name="comercio_id" value={comercio.id} />
          <label className="block text-xs">
            Desde
            <input type="date" name="desde" required min={fechaAR(ahora)} className="campo mt-1" />
          </label>
          <label className="block text-xs">
            Hasta (si es más de un día)
            <input type="date" name="hasta" min={fechaAR(ahora)} className="campo mt-1" />
          </label>
          <label className="block text-xs">
            Motivo (opcional)
            <input name="motivo" maxLength={80} placeholder="Vacaciones" className="campo mt-1" />
          </label>
          <BotonEnviar enviando="Agregando…" className="boton self-end rounded-xl px-4 py-2.5 text-sm font-semibold">
            Agregar cierre
          </BotonEnviar>
        </form>
        <p className="mt-4 text-xs text-white/75">
          Próximos feriados nacionales{comercio.abre_feriados ? " (marcaste que abrís los feriados)" : " (figurás cerrado; si abrís, marcalo en el horario)"}:{" "}
          {(feriados ?? []).map((f) => `${fechaCorta(f.fecha)} ${f.nombre}`).join(" · ") || "no hay en los próximos 3 meses"}.
        </p>
      </section>
      <section id="baja" className="tarjeta scroll-mt-28 rounded-3xl p-6">
        <h2 className="titulo-seccion">🚪 Dar de baja el comercio</h2>
        <p className="info mt-2 text-sm">
          Si ya no vas a vender por VeciRed, podés dar de baja el comercio sin borrar tu cuenta: vas a seguir pudiendo reservar como cualquier vecino.
          El comercio y sus productos dejan de verse, pero quedan guardados para reactivarlo cuando quieras desde “Mi perfil”. Las reservas en curso se
          cancelan y les avisamos a los clientes.
        </p>
        <form action={darDeBajaComercio} className="mt-4 space-y-4">
          <MotivoBaja />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="confirmo" value="si" required className="mt-1" />
            Entiendo que {comercio.nombre} deja de verse y que se cancelan las reservas en curso.
          </label>
          <BotonEnviar enviando="Dando de baja…" className="rounded-xl border border-[#ff6b6b] px-4 py-2.5 text-sm font-semibold text-[#ffb4b4] transition hover:bg-[#ff6b6b]/15">
            Dar de baja mi comercio
          </BotonEnviar>
        </form>
      </section>
      </>
      ) : null}
    </div>
  );
}

