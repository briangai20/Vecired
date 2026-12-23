import type { Metadata } from "next";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Dato, Encabezado } from "@/components/panel/partes";
import { fechaAR, plata, plataExacta } from "@/lib/formato";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { cuentaHasta, cuentaPorDia, cuentaTurno, finDelDia, type DatosTurno } from "@/lib/panel/caja";
import { MEDIOS, nombreMedio } from "@/lib/panel/gestion";
import { nombreMes } from "@/lib/panel/planilla";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { borrarMovimientoCaja } from "../gestion-acciones";
import { VerMas } from "@/components/panel/ver-mas";
import { PanelTurno } from "@/components/gestion/turno";
import { porCajero, type EstadoTurno } from "@/lib/panel/turnos";
import { FormCierre, FormMovimiento } from "./formularios";
import { cantidadDe } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Ventas y caja" };

const DIA = 86_400_000;

// Ventas del local día por día, la caja del turno (por medio de pago, con
// fiados, cobros, gastos y retiros) y el cierre de caja.
export default async function PaginaCaja({ searchParams }: { searchParams: Promise<{ dia?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "caja")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { dia: diaTxt } = await searchParams;
  const ahora = new Date();
  const hoy = fechaAR(ahora);
  const dia = diaTxt && /^\d{4}-\d{2}-\d{2}$/.test(diaTxt) && diaTxt <= hoy ? diaTxt : hoy;
  const inicioDia = `${dia}T00:00:00-03:00`;
  const finDia = new Date(new Date(inicioDia).getTime() + DIA).toISOString();
  const hace7 = new Date(new Date(`${hoy}T00:00:00-03:00`).getTime() - 6 * DIA).toISOString();
  const c = a.comercio.id;
  const supabase = await supabaseServidor();

  const { data: ultimo } = await supabase.from("caja_cierres").select("*").eq("comercio_id", c).order("hasta", { ascending: false }).limit(1).maybeSingle();
  // Turnos por cajero (si el comercio los usa): con uno abierto, la caja es la de ese turno.
  const conTurnos = usa(a, "turnos");
  const [{ data: estadoTurno }, { data: turno }, { data: deCajeros }] = conTurnos
    ? await Promise.all([
        supabase.rpc("estado_turno", { p_comercio: c }),
        supabase.from("turnos_caja").select("cajero, abierto_en, fondo").eq("comercio_id", c).is("cerrado_en", null).maybeSingle(),
        supabase.from("caja_cierres").select("cajero, efectivo_esperado, efectivo_contado").eq("comercio_id", c).not("cajero", "is", null).gte("hasta", new Date(ahora.getTime() - 30 * DIA).toISOString()).limit(1000),
      ])
    : [{ data: null }, { data: null }, { data: null }];
  const cajeros = porCajero(deCajeros ?? []);
  // El turno arranca en el último cierre (o hoy a las 0 h si nunca se cerró).
  const desde = turno ? turno.abierto_en : ultimo ? ultimo.hasta : new Date(`${hoy}T00:00:00-03:00`).toISOString();

  const [{ data: ventasDia }, { data: ventasTurno }, { data: cobros }, { data: movsCaja }, { data: semana }, { data: cierres }, { data: devueltas }, { data: anuladas }] = await Promise.all([
    supabase
      .from("ventas")
      .select("id, numero, total, medio_pago, creada_en, anulada_en, absorbido, autor_id, cliente:clientes(nombre), venta_items(nombre, cantidad, unidad), devoluciones(total)")
      .eq("comercio_id", c)
      .gte("creada_en", inicioDia)
      .lt("creada_en", finDia)
      .order("creada_en", { ascending: false })
      .limit(1000),
    paginado((d, h) => supabase.from("ventas").select("total, medio_pago, absorbido, creada_en, cliente:clientes(nombre)").eq("comercio_id", c).gte("creada_en", desde).is("anulada_en", null).order("id").range(d, h)),
    paginado((d, h) => supabase.from("cuenta_movimientos").select("monto, medio_pago, creado_en, cliente:clientes(nombre)").eq("comercio_id", c).eq("tipo", "pago").gte("creado_en", desde).order("id").range(d, h)),
    supabase.from("caja_movimientos").select("id, tipo, monto, medio_pago, concepto, creado_en").eq("comercio_id", c).gte("creado_en", desde).order("creado_en", { ascending: false }),
    paginado((d, h) => supabase.from("ventas").select("total, creada_en").eq("comercio_id", c).gte("creada_en", hace7).is("anulada_en", null).order("id").range(d, h)),
    supabase.from("caja_cierres").select("id, hasta, total_ventas, efectivo_esperado, efectivo_contado, nota, cajero").eq("comercio_id", c).order("hasta", { ascending: false }).limit(10),
    paginado((d, h) => supabase.from("devoluciones").select("total, medio_pago, creada_en").eq("comercio_id", c).gte("creada_en", desde).order("id").range(d, h)),
    // Ventas de antes que se anularon en este turno: la plata salió ahora de la caja.
    paginado((d, h) => supabase.from("ventas").select("total, absorbido, medio_pago, anulada_en").eq("comercio_id", c).lt("creada_en", desde).gte("anulada_en", desde).neq("medio_pago", "fiado").order("id").range(d, h)),
  ]);
  const devolucionesTurno = [
    ...(devueltas ?? []),
    ...(anuladas ?? []).map((v) => ({ total: Number(v.total) - Number(v.absorbido), medio_pago: v.medio_pago as string, creada_en: v.anulada_en! })),
  ];
  // Quién vendió cada cosa: solo lo ve el dueño.
  const esDueno = a.rol === "dueno";
  const { data: personas } = esDueno ? await supabase.rpc("personas_comercio", { p_comercio: c }) : { data: [] };
  const nombreDe = new Map((personas ?? []).map((p) => [p.usuario_id, p.nombre]));

  // Caja del turno
  const { porMedio, vendido, fiado, cobrado, entradas, salidas, devuelto, absorbido, entro, efectivo: efectivoTurno } = cuentaTurno({
    ventas: ventasTurno ?? [],
    cobros: cobros ?? [],
    movimientos: movsCaja ?? [],
    devoluciones: devolucionesTurno,
  });
  const fondo = turno ? Number(turno.fondo) : ultimo ? Number(ultimo.deja_en_caja) : 0;

  // Si la caja no se cerró a la noche, el turno junta varios días: se ven
  // día por día y se puede cerrar solo hasta el fin de un día anterior.
  const datosTurno: DatosTurno = {
    ventas: (ventasTurno ?? []).map((v) => ({ ...v, fecha: v.creada_en })),
    cobros: (cobros ?? []).map((m) => ({ ...m, fecha: m.creado_en })),
    movimientos: (movsCaja ?? []).map((m) => ({ ...m, fecha: m.creado_en })),
    devoluciones: devolucionesTurno.map((d) => ({ ...d, fecha: d.creada_en })),
  };
  const diasTurno = cuentaPorDia(datosTurno);
  const diasSinCerrar = diasTurno.filter((d) => d.dia < hoy);
  const resumenDias = (hastaDia?: string) =>
    diasTurno.length > 1
      ? diasTurno.filter((d) => !hastaDia || d.dia <= hastaDia).map((d) => ({ dia: d.dia, vendido: d.cuenta.vendido, entro: d.cuenta.entro, efectivo: d.cuenta.efectivo, porMedio: d.cuenta.porMedio }))
      : undefined;
  const detalleCierre = (k: ReturnType<typeof cuentaTurno>, hastaDia?: string) =>
    JSON.stringify({ porMedio: k.porMedio, vendido: k.vendido, fiado: k.fiado, cobrado: k.cobrado, entradas: k.entradas, salidas: k.salidas, devuelto: k.devuelto, absorbido: k.absorbido, porDia: resumenDias(hastaDia) });

  // Ventas del día elegido
  const validasDia = (ventasDia ?? []).filter((v) => !v.anulada_en);
  const totalDia = validasDia.reduce((t, v) => t + Number(v.total), 0);
  const ticket = validasDia.length ? totalDia / validasDia.length : 0;

  // Últimos 7 días
  const dias = Array.from({ length: 7 }, (_, i) => fechaAR(new Date(new Date(`${hoy}T12:00:00-03:00`).getTime() - (6 - i) * DIA)));
  const porDia = new Map(dias.map((d) => [d, 0]));
  for (const v of semana ?? []) {
    const d = fechaAR(new Date(v.creada_en));
    if (porDia.has(d)) porDia.set(d, (porDia.get(d) ?? 0) + Number(v.total));
  }
  const maxDia = Math.max(1, ...porDia.values());

  const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
  const fechaLarga = (d: string) => new Date(`${d}T12:00:00-03:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const fechaCorta = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const diaSem = (d: string) => new Date(`${d}T12:00:00-03:00`).toLocaleDateString("es-AR", { weekday: "short" }).replace(".", "");
  const otroDia = (n: number) => fechaAR(new Date(new Date(`${dia}T12:00:00-03:00`).getTime() + n * DIA));

  // Los últimos 13 meses para la planilla (de entrada, el mes pasado), sin
  // los de antes de que el comercio se sumara a VeciRed.
  const altaComercio = a.comercio.creado_en.slice(0, 7);
  const meses = Array.from({ length: 13 }, (_, i) => {
    const d = new Date(Date.UTC(Number(hoy.slice(0, 4)), Number(hoy.slice(5, 7)) - 1 - i, 1));
    return d.toISOString().slice(0, 7);
  }).filter((m, i) => i === 0 || m >= altaComercio);

  return (
    <>
      <Encabezado titulo="Ventas y caja" detalle="Lo que vendiste en el local, cómo te pagaron y el cierre de caja. Las reservas de VeciRed se cobran aparte, al retirar." />
      {conTurnos && estadoTurno ? (
        <div className="caja mb-4">
          <PanelTurno comercioId={c} estado={estadoTurno as unknown as EstadoTurno} />
        </div>
      ) : null}
      {diasSinCerrar.length && !turno ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-naranja-vivo bg-naranja/15 px-3 py-2 text-sm">
          <b>La caja no se cierra desde el {fechaCorta(desde)}.</b> {diasTurno.length > 1 ? `Este turno junta ${diasTurno.length} días: en “Caja del turno” ves cuánto entró cada uno. ` : ""}Si
          la noche del {fechaLarga(diasSinCerrar[0].dia)} contaste la plata, cerrá solo ese día con lo que contaste{diasTurno.length > diasSinCerrar.length || diasSinCerrar.length > 1 ? " y después el resto" : ""}.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato titulo={dia === hoy ? "Vendido hoy" : `Vendido el ${dia.slice(8)}/${dia.slice(5, 7)}`} valor={plata(totalDia)} detalle={`${validasDia.length} ${validasDia.length === 1 ? "venta" : "ventas"}`} />
        <Dato titulo="Ticket promedio" valor={plata(Math.round(ticket))} detalle="por venta" />
        <Dato titulo="Entró a la caja en este turno" valor={plata(entro)} detalle={`desde ${fechaCorta(desde)}`} />
        {fiado > 0 || usa(a, "clientes") ? (
          <Dato titulo="Fiado en este turno" valor={plata(fiado)} detalle="no entró a la caja" href={usa(a, "clientes") ? "/panel/clientes?ver=deben" : undefined} alerta={fiado > 0} />
        ) : null}
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1fr_26rem]">
        <ColumnaPegajosa desde="xl">
          <div className="space-y-5">
            <section className="caja p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-bold first-letter:uppercase">{fechaLarga(dia)}</h2>
                <div className="flex items-center gap-1 text-sm">
                  <Link href={`/panel/caja?dia=${otroDia(-1)}`} className="rounded-lg border border-marino/15 px-2.5 py-1 hover:bg-marino/5" aria-label="Día anterior">
                    ←
                  </Link>
                  <form action="/panel/caja">
                    <input type="date" name="dia" defaultValue={dia} max={hoy} aria-label="Elegir día" className="campo py-1 text-sm" />
                  </form>
                  {dia < hoy ? (
                    <Link href={`/panel/caja?dia=${otroDia(1)}`} className="rounded-lg border border-marino/15 px-2.5 py-1 hover:bg-marino/5" aria-label="Día siguiente">
                      →
                    </Link>
                  ) : null}
                </div>
              </div>
              {ventasDia?.length ? (
                <VerMas inicial={10} className="mt-3 divide-y divide-marino/10">
                  {ventasDia.map((v) => (
                    <li key={v.id} className={`py-2 text-sm ${v.anulada_en ? "opacity-55" : ""}`}>
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold">
                          N.º {String(v.numero).padStart(5, "0")} · {hora(v.creada_en)}
                        </span>
                        <span className={`font-bold ${v.anulada_en ? "line-through" : ""}`}>{plataExacta(Number(v.total))}</span>
                      </div>
                      <p className="line-clamp-2 text-xs text-marino/60">{v.venta_items.map((i) => cantidadDe(i.cantidad, i.unidad, i.nombre)).join(", ")}</p>
                      <p className="text-xs text-marino/50">
                        {v.anulada_en ? "Anulada" : nombreMedio(v.medio_pago)}
                        {v.cliente ? ` · ${v.cliente.nombre}` : ""}
                        {Number(v.absorbido) ? <span className="text-[#b45309]"> · sin cobrar {plataExacta(Number(v.absorbido))}</span> : null}
                        {esDueno && v.autor_id ? ` · vendió ${nombreDe.get(v.autor_id) ?? "otra cuenta"}` : ""}
                        {v.devoluciones.length ? <span className="text-[#c92a2a]"> · Devolvieron {plataExacta(v.devoluciones.reduce((t, d) => t + Number(d.total), 0))}</span> : null}
                      </p>
                    </li>
                  ))}
                </VerMas>
              ) : (
                <p className="mt-3 text-sm text-marino/65">No hubo ventas en el local ese día.</p>
              )}
            </section>
  
            <section className="caja p-4 sm:p-5">
              <h2 className="text-base font-bold">Últimos 7 días</h2>
              <div className="mt-3 flex h-36 items-end gap-2">
                {dias.map((d) => {
                  const t = porDia.get(d) ?? 0;
                  return (
                    <Link key={d} href={`/panel/caja?dia=${d}`} className="group flex h-full flex-1 flex-col items-center justify-end gap-1" title={plata(t)}>
                      <span className="text-[10px] text-marino/60">{t ? `$${Math.round(t / 1000)}k` : ""}</span>
                      <span className={`w-full rounded-t-md ${d === dia ? "bg-naranja-vivo" : "bg-marino/25 group-hover:bg-marino/40"}`} style={{ height: `${Math.max(2, (t / maxDia) * 100)}%` }} />
                      <span className={`text-[11px] ${d === dia ? "font-bold" : "text-marino/60"}`}>{d === hoy ? "Hoy" : diaSem(d)}</span>
                    </Link>
                  );
                })}
              </div>
            </section>
          </div>
  
        </ColumnaPegajosa>
        <ColumnaPegajosa desde="xl">
          <div className="space-y-5">
            <section className="caja space-y-3 p-4 sm:p-5">
              <div>
                <h2 className="text-base font-bold">Caja del turno</h2>
                <p className="text-xs text-marino/60">Desde {turno ? `que abrió ${turno.cajero}` : ultimo ? "el último cierre" : "hoy a las 0 h"} ({fechaCorta(desde)}).</p>
              </div>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt>Vendido en el local</dt>
                  <dd className="font-semibold">{plata(vendido)}</dd>
                </div>
                {fiado ? (
                  <div className="flex justify-between text-[#b45309]">
                    <dt>Fiado (no entró)</dt>
                    <dd className="font-semibold">−{plata(fiado)}</dd>
                  </div>
                ) : null}
                {cobrado ? (
                  <div className="flex justify-between text-[#15803d]">
                    <dt>Cobros de fiados</dt>
                    <dd className="font-semibold">+{plata(cobrado)}</dd>
                  </div>
                ) : null}
                {entradas ? (
                  <div className="flex justify-between text-[#15803d]">
                    <dt>Ingresos de plata</dt>
                    <dd className="font-semibold">+{plata(entradas)}</dd>
                  </div>
                ) : null}
                {salidas ? (
                  <div className="flex justify-between text-[#c92a2a]">
                    <dt>Gastos y retiros</dt>
                    <dd className="font-semibold">−{plata(salidas)}</dd>
                  </div>
                ) : null}
                {absorbido ? (
                  <div className="flex justify-between text-[#b45309]">
                    <dt>No cobrado (redondeo o sin cambio)</dt>
                    <dd className="font-semibold">−{plata(absorbido)}</dd>
                  </div>
                ) : null}
                {devuelto ? (
                  <div className="flex justify-between text-[#c92a2a]">
                    <dt>Devoluciones</dt>
                    <dd className="font-semibold">−{plata(devuelto)}</dd>
                  </div>
                ) : null}
                <div className="flex justify-between border-t border-marino/10 pt-1 text-base">
                  <dt className="font-bold">Entró a la caja</dt>
                  <dd className="font-black">{plata(entro)}</dd>
                </div>
              </dl>
              <div>
                <p className="text-xs font-semibold text-marino/70">Por medio de pago</p>
                <ul className="mt-1 space-y-0.5 text-sm">
                  {MEDIOS.filter((m) => porMedio[m.v]).map((m) => (
                    <li key={m.v} className="flex justify-between">
                      <span>
                        {m.icono} {m.t}
                      </span>
                      <span className="font-semibold">{plata(porMedio[m.v])}</span>
                    </li>
                  ))}
                  {!MEDIOS.some((m) => porMedio[m.v]) ? <li className="text-marino/60">Todavía no entró plata en este turno.</li> : null}
                </ul>
              </div>
              {diasTurno.length > 1 ? (
                <div>
                  <p className="text-xs font-semibold text-marino/70">Día por día</p>
                  <ul className="mt-1 divide-y divide-marino/10 text-sm">
                    {diasTurno.map(({ dia: d, cuenta: k }) => (
                      <li key={d} className="py-1.5">
                        <div className="flex justify-between gap-2">
                          <span className="first-letter:uppercase">{fechaLarga(d)}</span>
                          <span className="font-semibold">{plata(k.entro)}</span>
                        </div>
                        <p className="text-xs text-marino/60">
                          {MEDIOS.filter((m) => k.porMedio[m.v])
                            .map((m) => `${m.t} ${plata(k.porMedio[m.v])}`)
                            .join(" · ") || "Sin plata que entrara"}
                        </p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {turno ? (
                <div className="border-t border-marino/10 pt-3 text-sm">
                  <div className="flex justify-between">
                    <span>Abrió con</span>
                    <span>{plata(fondo)}</span>
                  </div>
                  <div className="flex justify-between font-bold">
                    <span>Efectivo que tendría que haber ahora</span>
                    <span>{plata(fondo + efectivoTurno)}</span>
                  </div>
                  <p className="mt-1 text-xs text-marino/60">En el mostrador no se muestra: el cajero cuenta la plata sin saber cuánto tiene que haber.</p>
                </div>
              ) : conTurnos && !entro && !vendido ? null : (
                <div className="border-t border-marino/10 pt-3">
                  <p className="mb-2 text-sm font-bold">Cierre de caja</p>
                  {conTurnos ? <p className="mb-2 text-xs text-marino/60">Hay movimientos de antes de abrir el turno. Cerralos acá o abrí el turno: la diferencia queda anotada.</p> : null}
                  <FormCierre
                    desde={desde}
                    fondo={fondo}
                    opciones={[
                      {
                        clave: "todo",
                        titulo: diasSinCerrar.length ? "Todo el turno, hasta ahora" : "",
                        efectivoTurno,
                        total: vendido,
                        absorbido,
                        detalle: detalleCierre({ porMedio, vendido, fiado, cobrado, entradas, salidas, devuelto, absorbido, entro, efectivo: efectivoTurno }),
                      },
                      ...diasSinCerrar.map(({ dia: d }) => {
                        const hasta = finDelDia(d);
                        const k = cuentaHasta(datosTurno, hasta);
                        return { clave: d, titulo: `Solo hasta el ${fechaLarga(d)} (todo ese día)`, hasta, efectivoTurno: k.efectivo, total: k.vendido, absorbido: k.absorbido, detalle: detalleCierre(k, d) };
                      }),
                    ]}
                  />
                </div>
              )}
            </section>
  
            <section className="caja space-y-3 p-4 sm:p-5">
              <h2 className="text-base font-bold">Gastos, retiros e ingresos</h2>
              <FormMovimiento />
              {movsCaja?.length ? (
                <VerMas inicial={8} className="divide-y divide-marino/10">
                  {movsCaja.map((m) => (
                    <li key={m.id} className="flex items-center gap-2 py-1.5 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">{m.concepto}</span>
                        <span className="text-marino/55">
                          {m.tipo === "ingreso" ? "Ingreso" : m.tipo === "retiro" ? "Retiro" : m.tipo === "absorbido" ? "Absorbido" : "Gasto"} · {nombreMedio(m.medio_pago)} · {hora(m.creado_en)}
                        </span>
                      </span>
                      <span className={`font-bold ${m.tipo === "ingreso" ? "text-[#15803d]" : "text-[#c92a2a]"}`}>
                        {m.tipo === "ingreso" ? "+" : "−"}
                        {plata(Number(m.monto))}
                      </span>
                      <form action={borrarMovimientoCaja}>
                        <input type="hidden" name="id" value={m.id} />
                        <BotonEnviar enviando="…" aria-label={`Borrar ${m.concepto}`} className="grid h-7 w-7 place-items-center rounded-lg text-marino/45 hover:bg-marino/5">
                          ✕
                        </BotonEnviar>
                      </form>
                    </li>
                  ))}
                </VerMas>
              ) : null}
            </section>
  
            {cajeros.length ? (
              <section className="caja p-4 sm:p-5">
                <h2 className="text-base font-bold">Por cajero</h2>
                <p className="text-xs text-marino/60">Lo que faltó y sobró en sus turnos de los últimos 30 días.</p>
                <ul className="mt-2 divide-y divide-marino/10 text-sm">
                  {cajeros.map((x) => (
                    <li key={x.nombre} className="flex flex-wrap items-baseline justify-between gap-x-3 py-1.5">
                      <span>
                        <b>{x.nombre}</b> <span className="text-xs text-marino/60">{x.turnos === 1 ? "1 turno" : `${x.turnos} turnos`}</span>
                      </span>
                      <span className="text-xs">
                        {x.faltante ? <b className="text-[#c92a2a]">faltaron {plata(x.faltante)}</b> : null}
                        {x.faltante && x.sobrante ? " · " : ""}
                        {x.sobrante ? <span className="text-[#b45309]">sobraron {plata(x.sobrante)}</span> : null}
                        {!x.faltante && !x.sobrante ? <span className="text-[#15803d]">siempre justo</span> : null}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}

            {cierres?.length ? (
              <section className="caja p-4 sm:p-5">
                <h2 className="text-base font-bold">Cierres anteriores</h2>
                <ul className="mt-2 divide-y divide-marino/10">
                  {cierres.map((ci) => {
                    const d = Number(ci.efectivo_contado) - Number(ci.efectivo_esperado);
                    return (
                      <li key={ci.id} className="text-xs">
                        <Link href={`/panel/caja/cierre/${ci.id}`} className="-mx-2 block rounded-lg px-2 py-1.5 hover:bg-marino/5">
                        <div className="flex justify-between gap-2">
                          <span className="font-semibold">
                            {fechaCorta(ci.hasta)}
                            {ci.cajero ? ` · ${ci.cajero}` : ""}
                          </span>
                          <span>Vendido {plata(Number(ci.total_ventas))}</span>
                        </div>
                        <p className={d === 0 ? "text-[#15803d]" : d > 0 ? "text-[#b45309]" : "text-[#c92a2a]"}>
                          {d === 0 ? "Cerró justo" : d > 0 ? `Sobraron ${plata(d)}` : `Faltaron ${plata(-d)}`}
                          {ci.nota ? ` · ${ci.nota}` : ""}
                          <span className="float-right text-marino/45">Ver resumen →</span>
                        </p>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ) : null}
  
            <section className="caja p-4 sm:p-5">
              <h2 className="text-base font-bold">Planilla para el contador</h2>
              <p className="mt-0.5 text-xs text-marino/60">Un Excel con todo el mes: resumen, ventas con su detalle, devoluciones, reservas de VeciRed retiradas, compras, fiado, caja y cierres.</p>
              <form action="/panel/caja/planilla" className="mt-3 flex flex-wrap items-center gap-2">
                <select name="mes" defaultValue={meses[1] ?? meses[0]} aria-label="Mes de la planilla" className="campo w-auto flex-1 py-2 text-sm">
                  {meses.map((m) => (
                    <option key={m} value={m}>
                      {nombreMes(m)}
                      {m === meses[0] ? " (en curso)" : ""}
                    </option>
                  ))}
                </select>
                <button className="boton rounded-xl px-4 py-2 text-sm font-semibold">Bajar Excel</button>
              </form>
            </section>
          </div>
        </ColumnaPegajosa>
      </div>
    </>
  );
}
