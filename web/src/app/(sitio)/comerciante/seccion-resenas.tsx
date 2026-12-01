import { BotonEnviar } from "@/components/boton-enviar";
import { FotoPerfil } from "@/components/foto-perfil";
import { Estrellas } from "@/components/insignias";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { responderResena } from "./acciones";
import { BorrarRespuesta } from "./borrar-respuesta";

// Reseñas de los clientes y las respuestas del comercio. La usan los dos paneles.
export async function SeccionResenas({ comercio, conTitulo = true }: { comercio: { id: number }; conTitulo?: boolean }) {
  const supabase = await supabaseServidor();
  const { data: resenas } = await supabase
    .from("resenas")
    .select("id, estrellas, texto, autor_nombre, autor_foto_url, creada_en, respuesta, respuesta_borrada_en")
    .eq("comercio_id", comercio.id)
    .order("creada_en", { ascending: false })
    .limit(50);
  return (
    <>
        {conTitulo ? <h2 className="titulo-seccion">⭐ Reseñas</h2> : null}
        <p className="info mt-2 text-sm">
          Lo que opinan tus clientes después de retirar. Respondé con amabilidad: tu respuesta se ve en tu página, debajo de la reseña, y le avisamos al cliente. Se responde una sola vez: no se puede modificar, solo borrar.
        </p>
        {resenas?.length ? (
          <div className="mt-4 divide-y divide-(--t-borde)">
            {resenas.map((r) => (
              <article key={r.id} className="py-4">
                <div className="flex items-center gap-3">
                  <FotoPerfil url={r.autor_foto_url} nombre={r.autor_nombre} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold">{r.autor_nombre}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Estrellas valor={r.estrellas} />
                      <span className="text-xs text-(--t-suave)">{new Date(r.creada_en).toLocaleDateString("es-AR")}</span>
                    </div>
                  </div>
                </div>
                {r.texto ? <p className="mt-3 text-sm">{r.texto}</p> : <p className="mt-3 text-sm text-(--t-tenue)">Sin comentario.</p>}
                {r.respuesta ? (
                  <>
                    <div className="mt-3 rounded-lg border-l-2 border-naranja-vivo bg-(--t-capa) p-2 text-sm">
                      <p className="text-xs font-semibold text-(--t-suave)">Tu respuesta</p>
                      <p className="mt-0.5 break-words">{r.respuesta}</p>
                    </div>
                    <div className="mt-2">
                      <BorrarRespuesta accion={responderResena} campo="resena" id={r.id} que="reseña" />
                    </div>
                  </>
                ) : r.respuesta_borrada_en ? (
                  <p className="mt-3 text-xs text-(--t-tenue)">Borraste tu respuesta: esta reseña ya no se puede volver a responder.</p>
                ) : (
                  <form action={responderResena} className="mt-3 space-y-2">
                    <input type="hidden" name="resena" value={r.id} />
                    <label className="block text-xs text-(--t-suave)">
                      Tu respuesta <span className="text-(--t-tenue)">(se envía una sola vez: después no se puede modificar, solo borrar)</span>
                      <textarea name="respuesta" required maxLength={1000} rows={2} className="campo mt-1" placeholder="¡Gracias por venir! Te esperamos de nuevo." />
                    </label>
                    <BotonEnviar enviando="Enviando…" className="boton rounded-xl px-4 py-2 text-sm font-semibold">
                      Responder
                    </BotonEnviar>
                  </form>
                )}
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-(--t-suave)">Todavía no tenés reseñas. Aparecen cuando un cliente retira su reserva y califica tu comercio.</p>
        )}
    </>
  );
}
