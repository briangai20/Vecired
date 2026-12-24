import { CONTAR_POR_DIA, inicioHoyAR } from "@/lib/panel/conteo-diario-datos";
import type { Metadata } from "next";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, incluye, puede, usa } from "@/lib/panel/acceso";
import { cuantosReponer } from "@/lib/panel/consultas";
import { cuantosRevisar } from "@/lib/panel/revisar-stock";
import { DIAS, frecuencia, hoyAR, MOMENTOS, NOMBRE_ROL_TAREA, tocaHoy, type TareaFija } from "@/lib/panel/gestion";
import { DIAS_FIADO_VIEJO, deudores } from "@/lib/panel/fiado";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { FormTarea, ListaHoy, Sugeridas, type TareaHoy } from "./lista-tareas";

export const metadata: Metadata = { title: "Tareas del día" };

const DIA = 86_400_000;

// Lo que hay que hacer hoy en el local: las tareas que se repiten (las arma el
// dueño o el encargado; todos las tildan) y las que surgen solas de los datos.
export default async function PaginaTareas() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "tareas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const c = a.comercio.id;
  const h = hoyAR();
  const hace7 = new Date(new Date(`${h.fecha}T12:00:00-03:00`).getTime() - 6 * DIA);
  const desde7 = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(hace7);
  const supabase = await supabaseServidor();
  const verProductos = puede(a, "productos");
  const conFiado = incluye(a, "gestion") && usa(a, "clientes");
  const conCompras = usa(a, "compras");
  const inicioHoy = new Date(inicioHoyAR()).toISOString();
  const [{ data: tareas }, { data: hechas }, { count: reservas }, reponer, { data: proveedores }, { data: saldos }, { data: clientes }, deuda, { count: exactos }, { count: contadosHoy }, porRevisar] = await Promise.all([
    supabase.from("tareas").select("id, texto, momento, dias, dia_mes, rol, activa, creada_en").eq("comercio_id", c).order("id"),
    supabase.from("tareas_hechas").select("tarea_id, dia, quien, hecha_en").eq("comercio_id", c).gte("dia", desde7),
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comercio_id", c).eq("estado", "pendiente"),
    verProductos && conCompras ? cuantosReponer(supabase, c) : 0,
    verProductos && conCompras && incluye(a, "gestion") ? supabase.from("proveedores").select("nombre, dias").eq("comercio_id", c) : Promise.resolve({ data: [] }),
    conFiado ? paginado((d, h) => supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", c).gt("saldo", 0).order("cliente_id").range(d, h)) : Promise.resolve({ data: [] }),
    conFiado ? paginado((d, h) => supabase.from("clientes").select("id, limite").eq("comercio_id", c).not("limite", "is", null).order("id").range(d, h)) : Promise.resolve({ data: [] }),
    conFiado ? deudores(supabase, c) : null,
    // Conteo de a poco: cuántos se pueden contar y cuántos se contaron hoy.
    verProductos ? supabase.from("productos").select("id", { count: "exact", head: true }).eq("comercio_id", c).eq("modo", "exacto") : Promise.resolve({ count: 0 }),
    verProductos ? supabase.from("conteos_producto").select("producto_id", { count: "exact", head: true }).eq("comercio_id", c).gte("contado_en", inicioHoy) : Promise.resolve({ count: 0 }),
    verProductos && usa(a, "revision") ? cuantosRevisar(supabase, c) : 0,
  ]);
  const aContar = Math.min(CONTAR_POR_DIA, exactos ?? 0);
  const viejos = [...(deuda?.values() ?? [])].filter((d) => d.dias >= DIAS_FIADO_VIEJO).length;
  const fijas = (tareas ?? []) as (TareaFija & { creada_en: string })[];
  const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
  const hechaHoy = new Map((hechas ?? []).filter((x) => x.dia === h.fecha).map((x) => [x.tarea_id, { quien: x.quien, hora: hora(x.hecha_en) }]));
  const deHoy: TareaHoy[] = fijas.filter((t) => tocaHoy(t, h)).map((t) => ({ ...t, hecha: hechaHoy.get(t.id) ?? null }));

  // Las que surgen solas de los datos.
  const pasanHoy = (proveedores ?? []).filter((p) => p.dias.includes(h.semana)).map((p) => p.nombre);
  const limite = new Map((clientes ?? []).map((x) => [x.id, Number(x.limite)]));
  const pasados = (saldos ?? []).filter((s) => limite.has(s.cliente_id) && Number(s.saldo) > (limite.get(s.cliente_id) ?? Infinity));
  const totalDeuda = (saldos ?? []).reduce((t, s) => t + Number(s.saldo), 0);
  const automaticas = [
    reservas ? { texto: `Responder ${reservas === 1 ? "1 reserva" : `${reservas} reservas`} de VeciRed`, href: "/panel/reservas" } : null,
    reponer && verProductos ? { texto: `Reponer ${reponer === 1 ? "1 producto" : `${reponer} productos`} sin stock o bajo el mínimo`, href: "/panel/reponer" } : null,
    pasanHoy.length ? { texto: `Tener listo el pedido: hoy pasa ${pasanHoy.join(", ")}`, href: "/panel/reponer" } : null,
    porRevisar ? { texto: `Revisar el stock de ${porRevisar === 1 ? "1 producto" : `${porRevisar} productos`} antes de que ${porRevisar === 1 ? "figure" : "figuren"} sin confirmar`, href: "/panel/productos/revisar" } : null,
    aContar && (contadosHoy ?? 0) < aContar ? { texto: `Contar ${aContar} productos del local (${contadosHoy ?? 0} de ${aContar} hechos)`, href: "/panel/conteo" } : null,
    pasados.length ? { texto: `Cobrar a ${pasados.length === 1 ? "1 cliente que pasó" : `${pasados.length} clientes que pasaron`} su límite de cuenta corriente`, href: "/panel/clientes?ver=deben" } : null,
    viejos ? { texto: `Cobrar a ${viejos === 1 ? "1 cliente que debe" : `${viejos} clientes que deben`} hace más de ${DIAS_FIADO_VIEJO} días`, href: "/panel/clientes?ver=viejos" } : null,
    !pasados.length && !viejos && totalDeuda > 0 && h.semana === 6 ? { texto: `Recordar las cuentas corrientes: te deben ${plata(totalDeuda)}`, href: "/panel/clientes?ver=deben" } : null,
  ].filter((x): x is { texto: string; href: string } => !!x);

  const fechaDe = (f: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(new Date(f));
  // Cómo vienen: de las tareas que tocaban cada día, cuántas se hicieron.
  const semana = Array.from({ length: 7 }, (_, i) => {
    const fecha = new Date(hace7.getTime() + i * DIA);
    const hd = hoyAR(fecha);
    // Solo las que ya existían ese día.
    const tocan = fijas.filter((t) => tocaHoy(t, hd) && fechaDe(t.creada_en) <= hd.fecha);
    const hechasDia = tocan.filter((t) => (hechas ?? []).some((x) => x.tarea_id === t.id && x.dia === hd.fecha)).length;
    return { etiqueta: i === 6 ? "Hoy" : DIAS[hd.semana].slice(0, 3), tocan: tocan.length, porc: tocan.length ? Math.round((hechasDia / tocan.length) * 100) : 0 };
  });

  const editar = verProductos;
  const fechaLarga = new Date().toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" });

  return (
    <>
      <Encabezado
        titulo="Tareas del día"
        detalle="Lo que hay que hacer hoy en el local. Cada uno tilda lo que termina y queda anotado quién lo hizo."
        acciones={
          editar ? (
            <>
              <Sugeridas yaCargadas={fijas.map((t) => t.texto)} />
              <FormTarea textoBoton="+ Nueva tarea" />
            </>
          ) : null
        }
      />

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_22rem]">
        <ColumnaPegajosa desde="lg">
          <section className="caja p-4 sm:p-5">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold">Hoy</h2>
              <span className="text-sm text-marino/60 first-letter:uppercase">{fechaLarga}</span>
            </div>
            {automaticas.length ? (
              <div className="mb-4 rounded-xl bg-naranja/10 p-3">
                <p className="text-xs font-semibold tracking-wide text-[#c2410c] uppercase">Surgen de tus datos</p>
                <ul className="mt-1 space-y-1">
                  {automaticas.map((x) => (
                    <li key={x.texto}>
                      <Link href={x.href} className="flex items-center justify-between gap-2 rounded-lg px-1 py-1 text-sm font-semibold hover:underline">
                        {x.texto} <span aria-hidden>→</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {deHoy.length ? (
              <ListaHoy tareas={deHoy} dia={h.fecha} />
            ) : (
              <p className="py-6 text-center text-sm text-marino/65">
                No hay tareas para hoy.{editar ? " Sumá las sugeridas o creá las tuyas." : ""}
              </p>
            )}
          </section>
  
        </ColumnaPegajosa>
        <ColumnaPegajosa desde="lg">
          <section className="caja p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold">Cómo vienen</h2>
              <span className="text-xs text-marino/60">Últimos 7 días</span>
            </div>
            {fijas.length ? (
              <>
                <div className="mt-3 flex h-28 items-end gap-2">
                  {semana.map((d) => (
                    <div key={d.etiqueta} className="flex h-full flex-1 flex-col items-center justify-end gap-1" title={`${d.porc}%`}>
                      <div className="relative w-full flex-1 overflow-hidden rounded-md bg-marino/8">
                        <div className="absolute inset-x-0 bottom-0 rounded-md bg-[#15803d]/70" style={{ height: `${d.porc}%` }} />
                      </div>
                      <span className="text-[11px] text-marino/60">{d.etiqueta}</span>
                      <span className="text-[10px] font-semibold">{d.tocan ? `${d.porc}%` : "—"}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-marino/55">Cuántas de las tareas que tocaban se hicieron cada día.</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-marino/60">Cuando cargues tareas, acá ves cuántas se hacen cada día.</p>
            )}
          </section>
        </ColumnaPegajosa>
      </div>

      <section className="caja mt-5 p-4 sm:p-5">
        <h2 className="text-base font-bold">Tareas que se repiten</h2>
        {fijas.length ? (
          <ul className="mt-2 divide-y divide-marino/10">
            {fijas.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 py-2">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-semibold">{t.texto}</p>
                  <p className="text-xs text-marino/60">
                    {MOMENTOS[t.momento]} · {frecuencia(t)}
                    {t.rol ? ` · ${NOMBRE_ROL_TAREA[t.rol]}` : ""}
                  </p>
                </div>
                {tocaHoy(t, h) ? <span className="rounded-full bg-[#15803d]/10 px-2 py-0.5 text-xs font-semibold text-[#15803d]">Toca hoy</span> : null}
                {editar ? <FormTarea tarea={t} textoBoton="Cambiar" chico /> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-marino/60">Todavía no hay tareas.{editar ? " Empezá con las sugeridas." : ""}</p>
        )}
        {!editar && fijas.length ? <p className="mt-2 text-xs text-marino/55">Solo el dueño o el encargado cambian las tareas. Todos pueden tildarlas.</p> : null}
      </section>
    </>
  );
}
