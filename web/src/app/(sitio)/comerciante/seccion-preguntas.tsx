import Link from "next/link";
import { BotonEnviar } from "@/components/boton-enviar";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { borrarPreguntaComercio, responderPregunta } from "./acciones";
import { BorrarRespuesta } from "./borrar-respuesta";

// Preguntas de los vecinos sobre los productos. La usan los dos paneles.
export async function SeccionPreguntas({ comercio, conTitulo = true }: { comercio: { id: number }; conTitulo?: boolean }) {
  const supabase = await supabaseServidor();
  const { data: preguntas } = await supabase
    .from("preguntas")
    .select("id, texto, creada_en, respuesta, respuesta_borrada_en, producto:productos(id, nombre)")
    .eq("comercio_id", comercio.id)
    .order("creada_en", { ascending: false })
    .limit(100);
  // Primero las que esperan respuesta.
  const cerrada = (q: { respuesta: string | null; respuesta_borrada_en: string | null }) => !!q.respuesta || !!q.respuesta_borrada_en;
  const listaPreguntas = [...(preguntas ?? [])].sort((a, b) => Number(cerrada(a)) - Number(cerrada(b)));
  return (
    <>
        {conTitulo ? <h2 className="titulo-seccion">💬 Preguntas de los vecinos</h2> : null}
        <p className="info mt-2 text-sm">
          Lo que preguntan en la página de tus productos. Respondé rápido: la pregunta y tu respuesta quedan a la vista de todos y le avisamos al vecino. Se responde una sola vez: no se puede modificar, solo borrar. Si una pregunta es ofensiva o no tiene que ver, podés borrarla.
        </p>
        {listaPreguntas.length ? (
          <div className="mt-4 divide-y divide-(--t-borde)">
            {listaPreguntas.map((q) => (
              <article key={q.id} className={`rounded-2xl border p-4 ${cerrada(q) ? "border-(--t-borde)" : "border-naranja-vivo/70"}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-(--t-suave)">
                  {q.producto ? (
                    <Link href={`/producto/${q.producto.id}#preguntas`} className="font-semibold text-(--t-texto) underline-offset-2 hover:underline">
                      {q.producto.nombre}
                    </Link>
                  ) : null}
                  <span>{new Date(q.creada_en).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}</span>
                </div>
                <p className="mt-2 text-sm break-words">“{q.texto}”</p>
                {q.respuesta ? (
                  <div className="mt-3 rounded-lg border-l-2 border-naranja-vivo bg-(--t-capa) p-2 text-sm">
                    <p className="text-xs font-semibold text-(--t-suave)">Tu respuesta</p>
                    <p className="mt-0.5 break-words">{q.respuesta}</p>
                  </div>
                ) : q.respuesta_borrada_en ? (
                  <p className="mt-3 text-xs text-(--t-tenue)">Borraste tu respuesta: esta pregunta ya no se puede volver a responder.</p>
                ) : null}
                <form action={responderPregunta} className="mt-3 space-y-2">
                  <input type="hidden" name="pregunta" value={q.id} />
                  {cerrada(q) ? null : (
                    <label className="block text-xs text-(--t-suave)">
                      Tu respuesta <span className="text-(--t-tenue)">(se envía una sola vez: después no se puede modificar, solo borrar)</span>
                      <textarea name="respuesta" required maxLength={1000} rows={2} className="campo mt-1" placeholder="¡Hola! Sí, lo tenemos. Te esperamos." />
                    </label>
                  )}
                  <div className="flex flex-wrap items-center gap-3">
                    {cerrada(q) ? null : (
                      <BotonEnviar enviando="Enviando…" className="boton rounded-xl px-4 py-2 text-sm font-semibold">
                        Responder
                      </BotonEnviar>
                    )}
                    {q.respuesta ? <BorrarRespuesta accion={responderPregunta} campo="pregunta" id={q.id} que="pregunta" /> : null}
                    <BotonEnviar
                      formAction={borrarPreguntaComercio}
                      name="borrar"
                      value="1"
                      enviando="Borrando…"
                      className="rounded-lg border border-(--t-borde) px-3 py-1.5 text-xs font-medium transition hover:border-(--t-borde-fuerte) hover:bg-(--t-capa-2) text-(--t-suave)"
                    >
                      Borrar pregunta
                    </BotonEnviar>
                  </div>
                </form>
              </article>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-(--t-suave)">Todavía no te hicieron preguntas. Aparecen acá cuando un vecino pregunta en la página de un producto.</p>
        )}
    </>
  );
}
