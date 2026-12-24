import type { Metadata } from "next";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { VerMas } from "@/components/panel/ver-mas";
import { fechaAR, plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { EXIGIR_POR_DEFECTO, NOMBRE_ACCION, type AccionCodigo } from "@/lib/panel/codigos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { FormCodigo, FormExigir } from "./formularios";

export const metadata: Metadata = { title: "Seguridad y registro" };

const DIA = 86_400_000;

// Solo el dueño: los dos códigos (el suyo y el del encargado), qué acciones
// los piden, el registro de todo lo sensible que se hizo en el comercio y
// quién vendió cuánto.
export default async function PaginaSeguridad({ searchParams }: { searchParams: Promise<{ accion?: string; quien?: string; dias?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "seguridad")!);
  if (estado !== "ok" || a.rol !== "dueno") return <Bloqueado motivo="sin-permiso" />;
  const sp = await searchParams;
  const dias = [1, 7, 30, 90].includes(Number(sp.dias)) ? Number(sp.dias) : 7;
  const hoy = fechaAR(new Date());
  const desde = new Date(new Date(`${hoy}T00:00:00-03:00`).getTime() - (dias - 1) * DIA).toISOString();
  const c = a.comercio.id;
  const supabase = await supabaseServidor();

  let consulta = supabase.from("registro_cambios").select("id, usuario_id, autorizo, accion, detalle, creado_en").eq("comercio_id", c).gte("creado_en", desde);
  if (sp.accion) consulta = consulta.eq("accion", sp.accion);
  if (sp.quien) consulta = consulta.eq("usuario_id", sp.quien);
  const [{ data: codigos }, { data: registro }, { data: personas }, { data: ventas }] = await Promise.all([
    supabase.rpc("estado_codigos", { p_comercio: c }),
    consulta.order("creado_en", { ascending: false }).limit(1000),
    supabase.rpc("personas_comercio", { p_comercio: c }),
    paginado((d, h) => supabase.from("ventas").select("autor_id, total, absorbido, anulada_en").eq("comercio_id", c).gte("creada_en", desde).order("id").range(d, h)),
  ]);
  const est = (codigos ?? {}) as { dueno?: boolean; encargado?: boolean; exigir?: AccionCodigo[] };
  const nombreDe = new Map((personas ?? []).map((p) => [p.usuario_id, p.nombre]));
  const nombre = (id: string | null) => (id ? (nombreDe.get(id) ?? "Otra cuenta") : "—");

  // Ventas por vendedor en el lapso elegido.
  const porVendedor = new Map<string, { ventas: number; total: number; anuladas: number; absorbido: number }>();
  for (const v of ventas ?? []) {
    const k = v.autor_id ?? "";
    const x = porVendedor.get(k) ?? { ventas: 0, total: 0, anuladas: 0, absorbido: 0 };
    if (v.anulada_en) x.anuladas++;
    else {
      x.ventas++;
      x.total += Number(v.total);
      x.absorbido += Number(v.absorbido) || 0;
    }
    porVendedor.set(k, x);
  }
  const vendedores = [...porVendedor.entries()].sort((x, y) => y[1].total - x[1].total);
  const fecha = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const acciones = Object.entries(NOMBRE_ACCION);
  const enlace = (cambio: Record<string, string | null>) => {
    const p = new URLSearchParams();
    const todo = { accion: sp.accion ?? null, quien: sp.quien ?? null, dias: String(dias), ...cambio };
    for (const [k, v] of Object.entries(todo)) if (v) p.set(k, v);
    return `/panel/seguridad?${p}`;
  };
  const incorrectos = (registro ?? []).filter((x) => x.accion === "codigo_incorrecto" || x.accion === "ingreso_incorrecto").length;

  return (
    <>
      <Encabezado
        titulo="Seguridad y registro"
        detalle="Elegí dos códigos (el tuyo y el del encargado o vendedor) para autorizar lo delicado, y mirá todo lo que se hizo en el comercio. Esta parte la ves solo vos."
      />

      {/* En el celular, primero los códigos: abajo del registro no se encontraban. */}
      <div className="grid items-start gap-5 max-xl:[&>*:last-child]:order-first xl:grid-cols-[1fr_24rem]">
        <ColumnaPegajosa desde="xl">
          <div className="space-y-5">
            <section className="caja p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold">Registro de cambios</h2>
                <div className="flex gap-1 text-xs" role="group" aria-label="Lapso">
                  {[1, 7, 30, 90].map((d) => (
                    <a key={d} href={enlace({ dias: String(d) })} className={`rounded-full border px-2.5 py-1 ${d === dias ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}>
                      {d === 1 ? "Hoy" : `${d} días`}
                    </a>
                  ))}
                </div>
              </div>
              <form action="/panel/seguridad" className="mt-3 flex flex-wrap gap-2 text-sm">
                <input type="hidden" name="dias" value={dias} />
                <select name="accion" defaultValue={sp.accion ?? ""} aria-label="Qué" className="campo w-auto py-1.5">
                  <option value="">Todo</option>
                  {acciones.map(([v, t]) => (
                    <option key={v} value={v}>
                      {t}
                    </option>
                  ))}
                </select>
                <select name="quien" defaultValue={sp.quien ?? ""} aria-label="Quién" className="campo w-auto py-1.5">
                  <option value="">Todos</option>
                  {(personas ?? []).map((p) => (
                    <option key={p.usuario_id} value={p.usuario_id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
                <button className="rounded-xl border border-marino/20 px-3 py-1.5 font-semibold hover:bg-marino/5">Filtrar</button>
              </form>
              {incorrectos ? (
                <p className="mt-3 rounded-xl bg-[#c92a2a]/10 px-3 py-2 text-sm font-semibold text-[#a61e1e]">
                  Ojo: pusieron {incorrectos === 1 ? "1 vez" : `${incorrectos} veces`} un código incorrecto en este lapso.
                </p>
              ) : null}
              {registro?.length ? (
                <VerMas inicial={15} paso={30} className="mt-3 divide-y divide-marino/10">
                  {registro.map((x) => (
                    <li key={x.id} className={`py-2 text-sm ${x.accion === "codigo_incorrecto" || x.accion === "ingreso_incorrecto" ? "text-[#a61e1e]" : ""}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-semibold">{NOMBRE_ACCION[x.accion] ?? x.accion}</span>
                        <span className="text-xs text-marino/55">{fecha(x.creado_en)}</span>
                      </div>
                      {x.detalle ? <p className="text-marino/80">{x.detalle}</p> : null}
                      <p className="text-xs text-marino/55">
                        {nombre(x.usuario_id)}
                        {x.autorizo ? ` · autorizado con el código ${x.autorizo === "dueno" ? "del dueño" : "del encargado"}` : ""}
                      </p>
                    </li>
                  ))}
                </VerMas>
              ) : (
                <p className="mt-3 text-sm text-marino/65">No hay cambios anotados en este lapso.</p>
              )}
            </section>
  
            <section className="caja p-4 sm:p-5">
              <h2 className="text-base font-bold">Quién vendió · {dias === 1 ? "hoy" : `últimos ${dias} días`}</h2>
              {vendedores.length ? (
                <ul className="mt-3 divide-y divide-marino/10 text-sm">
                  {vendedores.map(([id, x]) => (
                    <li key={id || "sin"} className="flex flex-wrap items-baseline justify-between gap-2 py-2">
                      <span className="font-semibold">{nombre(id || null)}</span>
                      <span className="text-right">
                        <b>{plata(x.total)}</b> en {x.ventas} {x.ventas === 1 ? "venta" : "ventas"}
                        <span className="block text-xs text-marino/60">
                          {[x.anuladas ? `${x.anuladas} anulada${x.anuladas === 1 ? "" : "s"}` : null, x.absorbido ? `no cobró ${plata(x.absorbido)} (redondeo o sin cambio)` : null].filter(Boolean).join(" · ") || " "}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-marino/65">No hubo ventas en el local en este lapso.</p>
              )}
              <p className="mt-2 text-xs text-marino/55">
                Cada venta queda a nombre de la cuenta con la que se hizo. Para saber quién vende, invitá a cada persona en Equipo para que entre con su cuenta.
              </p>
            </section>
          </div>
  
        </ColumnaPegajosa>
        <ColumnaPegajosa desde="xl">
          <div className="space-y-5">
            <section className="caja space-y-3 p-4 sm:p-5">
              <div>
                <h2 className="text-base font-bold">Códigos de autorización</h2>
                <p className="mt-0.5 text-xs text-marino/60">
                  Con los códigos creados, las acciones que elijas abajo piden uno de los dos antes de hacerse, aunque la cuenta sea la tuya. Queda anotado con cuál se
                  autorizó. Sin códigos, todo queda anotado igual pero no se pide nada.
                </p>
              </div>
              <FormCodigo rol="dueno" tiene={!!est.dueno} />
              <FormCodigo rol="encargado" tiene={!!est.encargado} />
            </section>
            <section className="caja p-4 sm:p-5">
              <h2 className="text-base font-bold">¿Qué pide código?</h2>
              <FormExigir exigir={est.exigir ?? EXIGIR_POR_DEFECTO} />
            </section>
            <p className="caja p-4 text-sm">
              En qué horario entra tu equipo, y los códigos para dejarlo entrar fuera de hora, se manejan en{" "}
              <Link href="/panel/equipo" className="font-semibold underline">
                Equipo
              </Link>
              .
            </p>
            <p className="caja p-4 text-sm">
              La contraseña y el mail con los que entrás a VeciRed se cambian en{" "}
              <Link href="/cuenta#acceso" className="font-semibold underline">
                Mi perfil
              </Link>
              .
            </p>
          </div>
        </ColumnaPegajosa>
      </div>
    </>
  );
}
