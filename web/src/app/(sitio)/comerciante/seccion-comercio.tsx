import { connection } from "next/server";
import { BotonEnviar } from "@/components/boton-enviar";
import { fechaAR } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { Tabla } from "@/lib/supabase/tipos";
import { agregarCierre, borrarCierre, darDeBajaComercio } from "./acciones";
import { FormComercio } from "./form-comercio";
import { MotivoBaja } from "./motivo-baja";

const fechaCorta = (f: string) => `${Number(f.slice(8))}/${Number(f.slice(5, 7))}`;

// Mi comercio: datos (nombre, dirección, horario, logo, verificación, mapa),
// días que cierra y dar de baja. La usan los dos paneles; "caja" son las
// clases de cada bloque en cada uno.
export async function SeccionComercio({ comercio, caja }: { comercio: Tabla<"comercios">; caja: string }) {
  await connection(); // usa la fecha de hoy: siempre en el momento del pedido
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: zonas }, { data: franjas }, { data: cierres }, { data: feriados }, { data: verificacion }, { data: cambio }] = await Promise.all([
    supabase.from("zonas").select("*").order("nombre"),
    supabase.from("horarios").select("*").eq("comercio_id", comercio.id),
    supabase.from("cierres").select("*").eq("comercio_id", comercio.id).gte("hasta", fechaAR(ahora)).order("desde"),
    supabase.from("feriados").select("*").neq("tipo", "puente").gte("fecha", fechaAR(ahora)).lte("fecha", fechaAR(ahora, 90)).order("fecha"),
    supabase.from("verificaciones_comercio").select("*").eq("comercio_id", comercio.id).maybeSingle(),
    // El último pedido de cambio de nombre (supabase/66_datos_protegidos.sql).
    supabase.from("cambios_nombre").select("*").eq("comercio_id", comercio.id).order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return (
    <>
      <section id="datos" className={caja}>
        <h2 className="titulo-seccion mb-1">🏪 Datos del comercio</h2>
        <p className="info mt-2 mb-4 text-sm">Nombre, dirección, WhatsApp, logo, verificación, horario de atención y ubicación en el mapa.</p>
        <FormComercio comercio={comercio} zonas={zonas ?? []} franjas={franjas ?? []} verificacion={verificacion} cambioNombre={cambio} />
      </section>

      <section id="cierres" className={caja}>
        <h2 className="titulo-seccion">📅 Días que cerrás</h2>
        <p className="info mt-2 text-sm">
          Vacaciones, inventario o cualquier día que no abras. Esos días figurás cerrado y las reservas esperan a que vuelvas a abrir.
        </p>
        {(cierres ?? []).length ? (
          <ul className="mt-3 space-y-2">
            {(cierres ?? []).map((ci) => (
              <li key={ci.id} className="flex items-center justify-between gap-3 border-b border-(--t-borde) py-2 text-sm">
                <span>
                  {fechaCorta(ci.desde)}
                  {ci.hasta !== ci.desde ? ` al ${fechaCorta(ci.hasta)}` : ""}
                  {ci.motivo ? ` · ${ci.motivo}` : ""}
                </span>
                <form action={borrarCierre}>
                  <input type="hidden" name="id" value={ci.id} />
                  <BotonEnviar enviando="Quitando…" className="rounded-lg border border-(--t-borde) px-3 py-1.5 text-xs font-medium transition hover:border-(--t-borde-fuerte) hover:bg-(--t-capa-2)">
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
        <p className="mt-4 text-xs text-(--t-suave)">
          Próximos feriados nacionales{comercio.abre_feriados ? " (marcaste que abrís los feriados)" : " (figurás cerrado; si abrís, marcalo en el horario)"}:{" "}
          {(feriados ?? []).map((f) => `${fechaCorta(f.fecha)} ${f.nombre}`).join(" · ") || "no hay en los próximos 3 meses"}.
        </p>
      </section>
      <section id="baja" className={`scroll-mt-28 ${caja}`}>
        <h2 className="titulo-seccion">🚪 Dar de baja el comercio</h2>
        <p className="info mt-2 text-sm">
          Si ya no vas a vender por VeciRed, podés dar de baja el comercio sin borrar tu cuenta: vas a seguir pudiendo reservar como cualquier vecino.
          El comercio y sus productos dejan de verse, pero quedan guardados para reactivarlo cuando quieras desde “Mi perfil”. Las reservas en curso se
          cancelan y les avisamos a los clientes.
        </p>
        <form action={darDeBajaComercio} className="mt-4 space-y-4">
          {/* Con sucursales, se da de baja solo este local. */}
          <input type="hidden" name="comercio" value={comercio.id} />
          <MotivoBaja />
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="confirmo" value="si" required className="mt-1" />
            Entiendo que {comercio.nombre} ({comercio.direccion}) deja de verse y que se cancelan sus reservas en curso.
          </label>
          <BotonEnviar enviando="Dando de baja…" className="rounded-xl border border-[#ff6b6b] px-4 py-2.5 text-sm font-semibold text-(--t-mal) transition hover:bg-[#ff6b6b]/15">
            Dar de baja mi comercio
          </BotonEnviar>
        </form>
      </section>
    </>
  );
}
