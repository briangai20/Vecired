import { AvisosCelular } from "@/components/avisos-celular";
import { BotonEnviar } from "@/components/boton-enviar";
import { Conversacion } from "@/components/conversacion";
import { FotoPerfil } from "@/components/foto-perfil";
import { configARCA } from "@/lib/arca/api";
import { disponibilidad, plata, totalReserva } from "@/lib/formato";
import { connection } from "next/server";
import { frasesComoRespuestas, respuestasPara } from "@/lib/respuestas-rapidas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import type { Enum } from "@/lib/supabase/tipos";
import { enlaceWhatsapp } from "@/lib/whatsapp";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { cambiarReserva, marcarNoVino, ofrecerAlternativas } from "./acciones";
import { FrasesPropias } from "./frases-propias";
import { HistorialReservas } from "./historial-reservas";
import { CancelarReprogramada } from "./cancelar-reprogramada";
import { BotonesReserva, ConfirmarRetiro, EstadoReserva, ReservaEnVivo, SiEstado } from "./reserva-en-vivo";
import { SelectorProductos } from "./selector-productos";
import { vaSuelto } from "@/lib/panel/peso";
import { mensajeReserva } from "@/lib/mensaje-reserva";

export const ESTADOS: Record<Enum<"estado_reserva">, string> = {
  pendiente: "Para responder",
  alternativa: "Esperando al cliente",
  aceptada: "Aceptada: falta retirar",
  retirada: "Retirada",
  no_retirada: "No retirada (volvió al stock)",
  rechazada: "Rechazada",
  cancelada: "Cancelada por el cliente",
  vencida: "Vencida",
};

// Las reservas del comercio: para responder, a retirar y el historial. La usan
// el panel de siempre y el panel nuevo (con colores que se adaptan a cada uno).
export async function SeccionReservas({ comercio, usuarioId, conTitulo = true, puedeFrases = false }: { comercio: { id: number; nombre: string; direccion: string }; usuarioId: string; conTitulo?: boolean; puedeFrases?: boolean }) {
  await connection(); // usa la hora actual: siempre en el momento del pedido
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: abiertasLeidas }, { count: terminadas }, { data: productos }, { data: avisosMensajes }, { data: propias, error: sinFrases }] = await Promise.all([
    supabase
      .from("reservas")
      .select("*, comprador:perfiles!reservas_comprador_id_fkey(nombre, telefono, foto_url), alternativas:reserva_alternativas(producto:productos(nombre)), mensajes(id, autor_id, texto, creado_en)")
      .eq("comercio_id", comercio.id)
      // Todas las que siguen en curso, sin tope: ninguna puede quedar escondida.
      .in("estado", ["pendiente", "alternativa", "aceptada"])
      .order("creada_en", { ascending: false }),
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comercio_id", comercio.id).not("estado", "in", "(pendiente,alternativa,aceptada)"),
    paginado((d, h) => supabase.from("productos").select("*").eq("comercio_id", comercio.id).order("nombre").order("id").range(d, h)),
    // Mensajes de clientes sin leer: un aviso "Mensaje de…" por mensaje.
    supabase.from("notificaciones").select("enlace").eq("usuario_id", usuarioId).is("leida_en", null).like("titulo", "Mensaje de %").limit(200),
    supabase.from("frases_comercio").select("frases").eq("comercio_id", comercio.id).maybeSingle(),
  ]);
  const usuario = { id: usuarioId };
  const frases = propias?.frases ?? [];
  // Dónde está cada producto en el local, para prepararlo rápido.
  const lugar = new Map((productos ?? []).filter((p) => p.ubicacion).map((p) => [p.id, p.ubicacion!]));
  const mensajesSinLeer = new Map<number, number>();
  for (const a of avisosMensajes ?? []) {
    const id = Number(/#reserva-(\d+)$/.exec(a.enlace ?? "")?.[1]);
    if (id) mensajesSinLeer.set(id, (mensajesSinLeer.get(id) ?? 0) + 1);
  }
  const abiertas = abiertasLeidas ?? [];
  // Las reservas del mismo pedido del carrito van juntas en una tarjeta.
  const grupos: (typeof abiertas)[] = [];
  for (const r of [...abiertas].sort((x, y) => x.id - y.id)) {
    const g = r.pedido ? grupos.find((x) => x[0].pedido === r.pedido) : undefined;
    if (g) g.push(r);
    else grupos.push([r]);
  }
  grupos.sort((x, y) => y[0].id - x[0].id);

  // Qué se le puede ofrecer en lugar de lo reservado: productos publicados,
  // con stock para esa cantidad, primero los del mismo grupo de variantes.
  const opciones = (productoId: number | null, cantidad: number) => {
    const original = (productos ?? []).find((p) => p.id === productoId);
    return (productos ?? [])
      .filter((p) => p.activo && !vaSuelto(p.unidad) && p.id !== productoId)
      .filter((p) => {
        const d = disponibilidad(p, ahora);
        return d.sePuede && (p.modo !== "exacto" || (p.stock ?? 0) >= cantidad);
      })
      .sort((a, b) => Number(b.grupo != null && b.grupo === original?.grupo) - Number(a.grupo != null && a.grupo === original?.grupo));
  };

  return (
    <>
        {conTitulo ? <h2 className="titulo-seccion">📦 Reservas</h2> : null}
        <p className="info mt-2 text-sm">Respondé cada reserva dentro de las 2 horas de tu horario de atención: si no, vence sola. Las que llegan con el local cerrado empiezan a contar cuando abrís. Si el cliente no retira en el horario que eligió, puede elegir otro una sola vez antes de que cierres (te avisamos y podés cancelarla con un motivo); si no, la reserva se cancela sola y el producto vuelve a tu stock.</p>
        <AvisosCelular variante="panel" />
        {abiertas.length === 0 ? (
          <p className="mt-3 text-sm text-(--t-suave)">No tenés reservas para responder. Aparecen acá en cuanto un vecino reserve.</p>
        ) : (
          <div className="mt-4 space-y-4">
            {grupos.map((g) => {
              const r = g[0];
              const esPedido = g.length > 1;
              const aceptadas = g.filter((x) => x.estado === "aceptada");
              const vencida = aceptadas.find((x) => x.retiro_hasta && new Date(x.retiro_hasta) < ahora);
              const reprogramada = aceptadas.find((x) => x.reprogramada_en);
              const aReprogramar = aceptadas.find((x) => x.reprogramar_hasta && !x.reprogramada_en);
              const sinCodigo = g.find((x) => x.retiro_sin_codigo);
              const totales = g.map((x) => totalReserva(x));
              const total = totales.some((t) => t == null) ? null : totales.reduce<number>((a, t) => a + (t ?? 0), 0);
              const nota = g.find((x) => x.nota)?.nota;
              const sinLeer = g.reduce((n, x) => n + (mensajesSinLeer.get(x.id) ?? 0), 0);
              return (
                // Una tarjeta por pedido: si el cliente reservó varios productos con el
                // carrito, van todos juntos y se aceptan o rechazan de a uno.
                <article key={r.pedido ?? r.id} id={`reserva-${r.id}`} className="scroll-mt-24 rounded-2xl border border-(--t-borde) p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{esPedido ? `🛒 Pedido de ${g.length} productos` : `${r.producto_nombre} × ${r.cantidad}`}</p>
                      <p className="text-xs text-(--t-suave)">
                        Retira: {r.retiro} · {g.some((x) => x.medio_pago === "online" && x.estado === "aceptada") ? "💳 Pagada: la cobrás al poner el código" : r.medio_pago === "online" && r.estado === "retirada" ? "Pagó online" : "Paga en el local"}
                      </p>
                    </div>
                    {r.retiro_ya ? <span className="shrink-0 rounded-full bg-naranja px-2 py-0.5 text-[11px] font-bold">⚡ Retiro ya · ya aceptada</span> : null}
                  </div>
                  {nota ? (
                    <p className="mt-3 rounded-xl border-l-4 border-naranja-vivo bg-naranja/10 px-3 py-2 text-sm break-words">
                      📝 <b>Aclaración del cliente:</b> {nota}
                    </p>
                  ) : null}
                  <Cliente comprador={r.comprador} mensaje={mensajeReserva(r.comprador?.nombre || "", comercio, g)} />

                  {esPedido ? <p className="mt-3 text-xs text-(--t-suave)">Aceptá lo que tenés y rechazá o reemplazá lo que no. Con un solo código retira todo lo aceptado.</p> : null}
                  <ul className={esPedido ? "mt-2 divide-y divide-(--t-borde) rounded-xl bg-(--t-capa) px-3" : ""}>
                    {g.map((x) => (
                      <li key={x.id} id={esPedido ? `reserva-${x.id}` : undefined} className={esPedido ? "scroll-mt-24 py-3" : ""}>
                        <ReservaEnVivo reserva={x.id} estado={x.estado} etiquetas={ESTADOS} accion={cambiarReserva} pagoLocal={x.medio_pago === "local"}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 text-sm">
                              {esPedido ? (
                                <p className="font-semibold">
                                  {x.producto_nombre} × {x.cantidad}
                                </p>
                              ) : null}
                              {x.producto_id && lugar.get(x.producto_id) ? (
                                <p className={`text-xs font-semibold break-words text-(--t-suave) ${esPedido ? "" : "mt-2"}`}>📍 Está en: {lugar.get(x.producto_id)}</p>
                              ) : null}
                              <p className={esPedido ? "text-xs text-(--t-suave)" : "mt-2"}>
                                {esPedido ? "" : "Total: "}
                                <b>{plata(totalReserva(x))}</b>
                                {x.promo ? <span className="ml-2 rounded-full bg-naranja px-2 py-0.5 text-[11px] font-bold">{x.promo}</span> : null}
                              </p>
                            </div>
                            <EstadoReserva />
                          </div>
                          {x.estado === "alternativa" ? (
                            <p className="mt-2 text-xs text-(--t-suave)">
                              Le ofreciste: {x.alternativas.map((a) => a.producto?.nombre).filter(Boolean).join(", ")}. Si no elige, podés rechazarlo.
                            </p>
                          ) : null}
                          <BotonesReserva conRetiro={false} />
                          <SiEstado es="pendiente">
                            <details className="mt-2 text-sm">
                              <summary className="cursor-pointer text-xs text-(--t-suave)">No lo tengo: ofrecer otro producto</summary>
                              {opciones(x.producto_id, x.cantidad).length ? (
                                <form action={ofrecerAlternativas} className="mt-2 space-y-2">
                                  <input type="hidden" name="reserva" value={x.id} />
                                  <p className="text-xs text-(--t-suave)">Elegí uno o más productos. El cliente elige cuál le sirve o lo saca del pedido sin costo.</p>
                                  <SelectorProductos titulo="Productos para ofrecer" maximo={10} productos={opciones(x.producto_id, x.cantidad)} />
                                  <BotonEnviar enviando="Enviando…" className="boton w-full rounded-xl py-2 text-sm font-semibold">
                                    Ofrecer al cliente
                                  </BotonEnviar>
                                </form>
                              ) : (
                                <p className="mt-2 text-xs text-(--t-suave)">No tenés otros productos con stock para ofrecer. Podés rechazarlo.</p>
                              )}
                            </details>
                          </SiEstado>
                        </ReservaEnVivo>
                      </li>
                    ))}
                  </ul>

                  {esPedido ? (
                    <p className="mt-3 text-sm">
                      Total del pedido: <b>{plata(total)}</b>
                    </p>
                  ) : null}
                  {reprogramada ? (
                    <div className="info mt-2 text-xs">
                      <p>🔁 El cliente cambió el horario de retiro a <b>{reprogramada.retiro}</b>.</p>
                      <CancelarReprogramada reserva={reprogramada.id} />
                    </div>
                  ) : aReprogramar ? (
                    <p className="info mt-2 text-xs">⏰ Se le pasó el horario al cliente: tiene hasta el cierre para elegir otro, o la reserva se cancela sola.</p>
                  ) : null}
                  {sinCodigo ? (
                    <p className="info mt-2 text-xs">
                      Entregada sin código: {sinCodigo.retiro_sin_codigo}.
                      {sinCodigo.reclamo_en ? <b className="mt-1 block">⚠ El cliente dice que no la retiró{sinCodigo.reclamo ? `: “${sinCodigo.reclamo}”` : ""}. Lo vamos a revisar.</b> : null}
                    </p>
                  ) : null}
                  {/* Un solo código para retirar todo lo aceptado. */}
                  {aceptadas.length ? (
                    <div className="mt-3">
                      {esPedido ? (
                        <p className="text-xs font-semibold">
                          Retiro: {aceptadas.length} de {g.length} productos aceptados
                        </p>
                      ) : null}
                      <ConfirmarRetiro reserva={aceptadas[0].id} pagoLocal={aceptadas[0].medio_pago === "local"} />
                    </div>
                  ) : null}
                  {vencida ? (
                    <form action={marcarNoVino} className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <input type="hidden" name="reserva" value={vencida.id} />
                      <span className="text-(--t-suave)">¿No vino en su horario?</span>
                      <BotonEnviar enviando="Cerrando…" className="rounded-lg border border-(--t-borde-fuerte) px-3 py-1.5 font-semibold hover:bg-(--t-capa-2)">
                        {esPedido ? "No vino: cerrar el pedido y devolver el stock" : "No vino: cerrar y devolver el stock"}
                      </BotonEnviar>
                    </form>
                  ) : null}
                  <Conversacion reserva={r.id} yo={usuario.id} otro="el cliente" iniciales={g.flatMap((x) => x.mensajes)} abierta sinLeer={sinLeer} rapidas={[...respuestasPara(aceptadas.length > 0), ...frasesComoRespuestas(frases)]} />
                </article>
              );
            })}
          </div>
        )}
        {puedeFrases && !sinFrases ? <FrasesPropias key={comercio.id} comercioId={comercio.id} iniciales={frases} /> : null}
        {terminadas ? <HistorialReservas comercio={comercio.id} cuantas={terminadas} etiquetas={ESTADOS} conFactura={!!configARCA()} /> : null}
    </>
  );
}

// Quién hizo la reserva: foto, nombre y cómo contactarlo.
function Cliente({
  comprador,
  mensaje,
}: {
  comprador: { nombre: string; telefono: string | null; foto_url: string | null } | null;
  mensaje: string; // para WhatsApp, según cómo va la reserva
}) {
  const nombre = comprador?.nombre || "Cliente";
  const whatsapp = enlaceWhatsapp(comprador?.telefono);
  return (
    <div className="mt-3 flex items-center gap-3 rounded-xl bg-(--t-capa) p-3">
      <FotoPerfil url={comprador?.foto_url} nombre={nombre} className="h-12 w-12 text-base" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold break-words">{nombre}</p>
        {comprador?.telefono ? (
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-(--t-suave)">
            <span>{comprador.telefono}</span>
            {whatsapp ? (
              <BotonWhatsapp telefono={comprador.telefono} texto={mensaje} titulo={`Mensaje para ${nombre.split(" ")[0]}`} className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-medium text-(--t-texto) transition hover:border-(--t-borde-fuerte) hover:bg-(--t-capa-2)">
                Avisarle por WhatsApp
              </BotonWhatsapp>
            ) : null}
            <a href={`tel:${comprador.telefono.replace(/[^\d+]/g, "")}`} className="rounded-lg border border-(--t-borde) px-3 py-1.5 font-medium text-(--t-texto) transition hover:border-(--t-borde-fuerte) hover:bg-(--t-capa-2)">
              Llamar
            </a>
          </div>
        ) : (
          <p className="text-xs text-(--t-suave)">No cargó teléfono</p>
        )}
      </div>
    </div>
  );
}
