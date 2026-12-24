import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { cambiar, quitar } from "./acciones";
import { CamposPermisos } from "./campos-permisos";
import { FormInvitar } from "./form-invitar";
import { HorarioEquipo, type IngresoVista } from "./horario";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import { cuandoAbre, horaDe, textoHoras } from "@/lib/panel/ingreso";
import { mensajeInvitacion } from "@/lib/plantilla-mail";
import { SITIO } from "@/lib/sitio";

export const metadata: Metadata = { title: "Equipo" };

const NOMBRE_PERMISO: Record<string, string> = { productos: "productos", numeros: "números", comercio: "mi comercio" };

// El equipo del comercio (solo el dueño): quién entra al panel y qué puede hacer.
export default async function PaginaEquipo() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "equipo")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const c = a.comercio.id;
  const ahora = new Date().toISOString();
  const [{ data: equipo }, { data: activo }, { count: horarios }, { data: codigos }, { data: personas }] = await Promise.all([
    supabase.rpc("equipo_de", { p_comercio: c }),
    supabase.rpc("horario_del_equipo", { p_comercio: c }),
    supabase.from("horarios").select("dia", { count: "exact", head: true }).eq("comercio_id", c),
    // Códigos de ingreso sin usar, y quién está adentro fuera de hora con uno.
    supabase.from("codigos_ingreso").select("id, horas, vence_en, usado_por, hasta").eq("comercio_id", c).or(`and(usado_en.is.null,vence_en.gt.${ahora}),hasta.gt.${ahora}`).order("id"),
    supabase.rpc("personas_comercio", { p_comercio: c }),
  ]);
  const lista = equipo ?? [];
  const ingresos = (codigos ?? []).map(
    (x): IngresoVista => ({
      id: x.id,
      usado: !!x.usado_por,
      texto: x.usado_por ? `${personas?.find((p) => p.usuario_id === x.usado_por)?.nombre ?? "Alguien del equipo"} puede estar hasta las ${horaDe(x.hasta!)}` : `Código sin usar por ${textoHoras(x.horas)}: vence ${cuandoAbre(x.vence_en)}`,
    }),
  );

  return (
    <>
      <Encabezado titulo="Equipo" detalle="Sumá a tus encargados y empleados: cada uno entra con su propia cuenta y ve solo lo que le permitís." />
      <div className="grid gap-5 lg:grid-cols-[1fr_24rem]">
        <section className="caja p-4 sm:p-6">
          <h2 className="text-base font-bold">Quiénes están</h2>
          <ul className="mt-3 divide-y divide-marino/10">
            <li className="flex items-center justify-between gap-3 py-3 text-sm">
              <span className="min-w-0">
                <span className="block font-semibold">{a.usuario.nombre || a.usuario.email} (vos)</span>
                <span className="block text-xs text-marino/60">{a.usuario.email}</span>
              </span>
              <span className="shrink-0 rounded-full bg-marino px-2.5 py-0.5 text-xs font-semibold text-white">Dueño</span>
            </li>
            {lista.map((m) => (
              <li key={`${m.tipo}-${m.id}`} className="py-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="block font-semibold">{m.tipo === "invitacion" ? m.email : m.nombre}</span>
                    <span className="block text-xs text-marino/60">
                      {m.tipo === "invitacion" ? "Invitación pendiente: entra cuando cree su cuenta con este mail" : m.email}
                    </span>
                  </span>
                  <span className="shrink-0 rounded-full border border-marino/20 px-2.5 py-0.5 text-xs font-semibold">
                    {m.rol === "encargado" ? "Encargado" : "Empleado"}
                    {m.permisos.length ? ` + ${m.permisos.map((x) => NOMBRE_PERMISO[x] ?? x).join(", ")}` : ""}
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-start gap-2">
                  {m.tipo === "miembro" ? (
                    <details className="min-w-0 flex-1 basis-64">
                      <summary className="cursor-pointer text-xs font-semibold text-[#c2410c]">Cambiar qué puede hacer</summary>
                      <form action={cambiar} className="mt-2 space-y-2">
                        <input type="hidden" name="id" value={m.id} />
                        <CamposPermisos rol={m.rol} permisos={m.permisos} />
                        <BotonEnviar enviando="Guardando…" className="boton rounded-xl px-4 py-2 text-xs font-semibold">
                          Guardar
                        </BotonEnviar>
                      </form>
                    </details>
                  ) : null}
                  {m.tipo === "invitacion" ? (
                    <BotonWhatsapp texto={mensajeInvitacion({ sitio: SITIO, email: m.email, comercio: a.comercio.nombre, rol: m.rol === "encargado" ? "encargado" : "empleado", yaTieneCuenta: false })} titulo="Mandar la invitación por WhatsApp" className="rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-medium hover:bg-marino/5">
                      Avisarle por WhatsApp
                    </BotonWhatsapp>
                  ) : null}
                  <form action={quitar}>
                    <input type="hidden" name="id" value={m.id} />
                    <input type="hidden" name="tipo" value={m.tipo} />
                    <BotonEnviar enviando="Quitando…" className="rounded-lg border border-marino/20 px-3 py-1.5 text-xs font-medium hover:bg-marino/5">
                      {m.tipo === "invitacion" ? "Cancelar invitación" : "Quitar del equipo"}
                    </BotonEnviar>
                  </form>
                </div>
              </li>
            ))}
          </ul>
          {!lista.length ? <p className="mt-2 text-sm text-marino/65">Todavía no sumaste a nadie.</p> : null}
        </section>
        <div className="space-y-5">
        <HorarioEquipo comercio={a.comercio.nombre} activo={activo !== false} conHorarios={!!horarios} ingresos={ingresos} />
        <section className="caja h-fit p-4 sm:p-6">
          <h2 className="text-base font-bold">Sumar a alguien</h2>
          <p className="mt-1 mb-3 text-xs text-marino/65">
            Si ya tiene cuenta en VeciRed, entra enseguida. Si no, que se registre con este mail y entra sola. El plan, el pago y el equipo son siempre solo tuyos.
          </p>
          <FormInvitar />
        </section>
        </div>
      </div>
    </>
  );
}
