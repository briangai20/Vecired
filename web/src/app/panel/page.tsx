import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Dato, Encabezado } from "@/components/panel/partes";
import { IconoPanel } from "@/components/panel/iconos";
import { PrimerosPasos, type Paso } from "@/components/panel/primeros-pasos";
import { disponibilidad, fechaAR, plata } from "@/lib/formato";
import { partesPago } from "@/lib/panel/pagos";
import { accesoPanel, estadoSeccion, puede, usa } from "@/lib/panel/acceso";
import { diasParaVencer } from "@/lib/panel/revisar-stock";
import { novedades } from "@/lib/panel/modulos";
import { descartarNovedades } from "./gestion/acciones";
import { hayQueReponer, hoyAR, tocaHoy, type TareaFija } from "@/lib/panel/gestion";
import { cuentasProveedores, resumenDeudas } from "@/lib/panel/deudas";
import { traerDeudas } from "./compras/deudas/datos";
import { DIAS_FIADO_VIEJO, deudores } from "@/lib/panel/fiado";
import { SECCIONES } from "@/lib/panel/secciones";
import { DIAS_AVISO, sumarDias } from "@/lib/panel/vencimientos";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Resumen" };

const DIA = 86_400_000;

const MOTIVO: Record<string, string> = {
  venta: "Venta en el local",
  venta_anulada: "Venta anulada",
  reserva: "Reserva de VeciRed",
  devolucion: "Devolución",
  ajuste: "Cambio a mano",
  inicial: "Producto nuevo",
  compra: "Compra al proveedor",
  vencido: "Se tiró por vencido",
};

// El día de un vistazo: cuánto se vendió, cuánta plata hay en la caja, lo que
// te deben y lo que hay que hacer hoy (cada cosa lleva a su sección).
export default async function Resumen() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const c = a.comercio;
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const h = hoyAR(ahora);
  const inicioHoy = `${h.fecha}T00:00:00-03:00`;
  const verNumeros = puede(a, "numeros");
  const ver = (id: string) => estadoSeccion(a, SECCIONES.find((s) => s.id === id)!) === "ok";
  const [verCaja, verClientes, verTareas, verReponer, verCompras] = [ver("caja"), ver("clientes"), ver("tareas"), ver("reponer"), ver("compras")];
  const conTurnos = usa(a, "turnos");
  const nada = Promise.resolve({ data: null });

  // Efectivo que debería haber en la caja: el fondo del último cierre más lo
  // que entró y salió en efectivo desde entonces (igual que en Ventas y caja).
  async function caja() {
    const [{ data: ultimo }, { data: turno }] = await Promise.all([
      supabase.from("caja_cierres").select("hasta, deja_en_caja").eq("comercio_id", c.id).order("hasta", { ascending: false }).limit(1).maybeSingle(),
      // Con un turno de cajero abierto, la caja es la de ese turno.
      conTurnos ? supabase.from("turnos_caja").select("cajero, abierto_en, fondo").eq("comercio_id", c.id).is("cerrado_en", null).maybeSingle() : Promise.resolve({ data: null }),
    ]);
    const desde = turno ? turno.abierto_en : ultimo ? ultimo.hasta : inicioHoy;
    const [{ data: v }, { data: cobros }, { data: movs }, { data: devs }, { data: anuladas }] = await Promise.all([
      paginado((d, h) => supabase.from("ventas").select("total, absorbido, medio_pago, medio2, monto2").eq("comercio_id", c.id).or("medio_pago.eq.efectivo,medio2.eq.efectivo").is("anulada_en", null).gte("creada_en", desde).order("id").range(d, h)),
      paginado((d, h) => supabase.from("cuenta_movimientos").select("monto").eq("comercio_id", c.id).eq("tipo", "pago").eq("medio_pago", "efectivo").gte("creado_en", desde).order("id").range(d, h)),
      supabase.from("caja_movimientos").select("tipo, monto").eq("comercio_id", c.id).eq("medio_pago", "efectivo").gte("creado_en", desde),
      supabase.from("devoluciones").select("total").eq("comercio_id", c.id).eq("medio_pago", "efectivo").gte("creada_en", desde),
      supabase.from("ventas").select("total, absorbido, medio_pago, medio2, monto2").eq("comercio_id", c.id).or("medio_pago.eq.efectivo,medio2.eq.efectivo").lt("creada_en", desde).gte("anulada_en", desde),
    ]);
    // Con dos medios de pago, solo la parte en efectivo.
    const enEfectivo = (x: { total: number; absorbido: number; medio_pago: string; medio2: string | null; monto2: number | null }) =>
      partesPago(x).reduce((t, p) => t + (p.medio === "efectivo" ? p.monto : 0), 0) - Number(x.absorbido);
    const efectivo =
      Number(turno ? turno.fondo : (ultimo?.deja_en_caja ?? 0)) +
      (v ?? []).reduce((t, x) => t + enEfectivo(x), 0) -
      (anuladas ?? []).reduce((t, x) => t + enEfectivo(x), 0) -
      (cobros ?? []).reduce((t, x) => t + Number(x.monto), 0) +
      (movs ?? []).reduce((t, x) => t + (x.tipo === "ingreso" ? 1 : -1) * Number(x.monto), 0) -
      (devs ?? []).reduce((t, x) => t + Number(x.total), 0);
    // Quedó sin cerrar: hubo ventas desde el último cierre en algún día anterior a hoy.
    const { count: sinCerrar } =
      ultimo && !turno && new Date(desde) < new Date(inicioHoy)
        ? await supabase.from("ventas").select("id", { count: "exact", head: true }).eq("comercio_id", c.id).is("anulada_en", null).gte("creada_en", desde).lt("creada_en", inicioHoy)
        : { count: 0 };
    return { efectivo, desde, cajero: turno?.cajero ?? null, cerroHoy: !turno && !!ultimo && fechaAR(new Date(ultimo.hasta)) === h.fecha, sinCerrar: !!sinCerrar };
  }

  const haceUnaSemana = new Date(ahora.getTime() - 7 * DIA);
  const [
    { data: ventas },
    { data: antes },
    { data: reservas },
    { data: productos },
    { data: movimientos },
    { data: siempre },
    { data: semana },
    datosCaja,
    { data: saldos },
    { data: limites },
    { data: tareas },
    { data: hechas },
    { data: proveedores },
    { count: preguntas },
    { count: resenas },
    deudas,
    { count: ventasTotales },
    { data: vencen },
    aProveedores,
  ] = await Promise.all([
    supabase.from("ventas").select("total, anulada_en").eq("comercio_id", c.id).gte("creada_en", inicioHoy),
    // El mismo día de la semana pasada, hasta esta misma hora: para comparar.
    verNumeros
      ? supabase
          .from("ventas")
          .select("total")
          .eq("comercio_id", c.id)
          .is("anulada_en", null)
          .gte("creada_en", `${fechaAR(haceUnaSemana)}T00:00:00-03:00`)
          .lte("creada_en", haceUnaSemana.toISOString())
          .limit(5000)
      : nada,
    supabase.from("reservas").select("estado").eq("comercio_id", c.id).in("estado", ["pendiente", "aceptada"]),
    paginado((d, h) => supabase.from("productos").select("id, activo, modo, stock, stock_minimo, unidad, semaforo, actualizado_en, proveedor_id").eq("comercio_id", c.id).order("id").range(d, h)),
    puede(a, "productos")
      ? supabase.from("stock_movimientos").select("id, producto_nombre, cantidad, unidad, motivo, creado_en").eq("comercio_id", c.id).order("creado_en", { ascending: false }).limit(6)
      : Promise.resolve({ data: [] }),
    // Totales desde que empezó (no se borran) y lo de los últimos 7 días.
    verNumeros ? supabase.rpc("estadisticas_comercio", { p_comercio: c.id, p_desde: "2000-01-01T00:00:00Z" }) : nada,
    verNumeros ? supabase.rpc("estadisticas_comercio", { p_comercio: c.id }) : nada,
    verCaja ? caja() : null,
    verClientes ? paginado((d, h) => supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", c.id).gt("saldo", 0).order("cliente_id").range(d, h)) : nada,
    verClientes ? paginado((d, h) => supabase.from("clientes").select("id, limite").eq("comercio_id", c.id).not("limite", "is", null).order("id").range(d, h)) : nada,
    verTareas ? supabase.from("tareas").select("id, texto, momento, dias, dia_mes, rol, activa").eq("comercio_id", c.id).order("id") : nada,
    verTareas ? supabase.from("tareas_hechas").select("tarea_id").eq("comercio_id", c.id).eq("dia", h.fecha) : nada,
    verCompras ? supabase.from("proveedores").select("id, nombre, dias").eq("comercio_id", c.id) : nada,
    puede(a, "vender") ? supabase.from("preguntas").select("id", { count: "exact", head: true }).eq("comercio_id", c.id).is("respuesta", null).is("respuesta_borrada_en", null) : Promise.resolve({ count: 0 }),
    puede(a, "vender") ? supabase.from("resenas").select("id", { count: "exact", head: true }).eq("comercio_id", c.id).is("respuesta", null).is("respuesta_borrada_en", null) : Promise.resolve({ count: 0 }),
    verClientes ? deudores(supabase, c.id) : null,
    supabase.from("ventas").select("id", { count: "exact", head: true }).eq("comercio_id", c.id),
    ver("vencimientos") ? supabase.from("vencimientos").select("vence").eq("comercio_id", c.id).is("retirado_en", null).lte("vence", sumarDias(h.fecha, DIAS_AVISO)).limit(1000) : nada,
    ver("deudas") ? traerDeudas(supabase, c.id) : null,
  ]);
  const tot = siempre?.[0];
  const sem = semana?.[0];

  // Ventas
  const validas = (ventas ?? []).filter((v) => !v.anulada_en);
  const totalHoy = validas.reduce((t, v) => t + Number(v.total), 0);
  const totalAntes = (antes ?? []).reduce((t, v) => t + Number(v.total), 0);
  const nombreDia = haceUnaSemana.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long" });
  const comparacion = !antes
    ? null
    : totalAntes === 0
      ? totalHoy > 0
        ? `El ${nombreDia} pasado a esta hora no habías vendido`
        : null
      : `${totalHoy >= totalAntes ? "▲" : "▼"} ${Math.abs(Math.round(((totalHoy - totalAntes) / totalAntes) * 100))}% que el ${nombreDia} pasado a esta hora`;

  // Reservas, stock y preguntas
  const pendientes = (reservas ?? []).filter((x) => x.estado === "pendiente").length;
  const aRetirar = (reservas ?? []).filter((x) => x.estado === "aceptada").length;
  const todos = productos ?? [];
  const estados = todos.filter((p) => p.activo).map((p) => disponibilidad(p, ahora));
  const sinConfirmar = estados.filter((d) => d.texto === "Stock sin confirmar").length;
  const conRevision = puede(a, "productos") && usa(a, "revision");
  const porRevisar = conRevision ? todos.filter((p) => p.activo && diasParaVencer(p, ahora) != null).length : 0;
  const bajos = todos.filter(hayQueReponer);
  const sinStock = bajos.filter((p) => (p.stock ?? 0) <= 0).length;
  const pasanHoy = (proveedores ?? [])
    .filter((p) => p.dias.includes(h.semana))
    .map((p) => ({ nombre: p.nombre, pedir: bajos.filter((x) => x.proveedor_id === p.id).length }));

  // Fiado
  const limite = new Map((limites ?? []).map((x) => [x.id, Number(x.limite)]));
  const deuda = (saldos ?? []).reduce((t, s) => t + Number(s.saldo), 0);
  const viejos = [...(deudas?.values() ?? [])].filter((d) => d.dias >= DIAS_FIADO_VIEJO);
  const pasados = (saldos ?? []).filter((s) => limite.has(s.cliente_id) && Number(s.saldo) > (limite.get(s.cliente_id) ?? Infinity)).length;

  const debo = aProveedores ? resumenDeudas(cuentasProveedores(aProveedores.compras, aProveedores.movimientos), h.fecha) : null;

  // Tareas de hoy
  const deHoy = ((tareas ?? []) as TareaFija[]).filter((t) => tocaHoy(t, h));
  const hechasIds = new Set((hechas ?? []).map((x) => x.tarea_id));
  const faltan = deHoy.filter((t) => !hechasIds.has(t.id));
  const porcTareas = deHoy.length ? Math.round(((deHoy.length - faltan.length) / deHoy.length) * 100) : 0;

  const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
  const fechaCorta = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });

  // Los cuatro números de arriba, por orden de importancia (según lo que puede ver cada uno).
  const datos = [
    {
      titulo: "Ventas de hoy en el local",
      valor: verNumeros ? plata(totalHoy) : String(validas.length),
      detalle: verNumeros ? comparacion ?? `${validas.length} ${validas.length === 1 ? "venta" : "ventas"}` : "ventas",
      href: verCaja ? "/panel/caja" : "/panel/mostrador",
      ver: true,
    },
    datosCaja && {
      titulo: "Efectivo en la caja",
      valor: plata(datosCaja.efectivo),
      detalle: datosCaja.cajero ? `turno de ${datosCaja.cajero}, desde las ${hora(datosCaja.desde)}` : datosCaja.cerroHoy ? `desde el cierre de las ${hora(datosCaja.desde)}` : `contando desde el ${fechaCorta(datosCaja.desde)}`,
      href: "/panel/caja",
      ver: true,
    },
    verClientes && {
      titulo: "Te deben en cuenta corriente",
      valor: plata(deuda),
      detalle: `${(saldos ?? []).length} ${(saldos ?? []).length === 1 ? "cliente" : "clientes"}${pasados ? ` · ${pasados} pasado${pasados === 1 ? "" : "s"} del límite` : ""}`,
      href: "/panel/clientes?ver=deben",
      alerta: pasados > 0,
      ver: true,
    },
    { titulo: "Reservas para responder", valor: String(pendientes), detalle: `${aRetirar} para retirar`, href: "/panel/reservas", alerta: pendientes > 0, ver: puede(a, "vender") },
    { titulo: "Para reponer", valor: String(bajos.length), detalle: `${sinStock} sin stock · bajo el mínimo`, href: "/panel/reponer", alerta: bajos.length > 0, ver: verReponer },
    { titulo: "Stock sin confirmar", valor: String(sinConfirmar), detalle: "Hace días que no se toca", href: conRevision ? "/panel/productos/revisar" : "/panel/productos", alerta: sinConfirmar > 0, ver: puede(a, "productos") },
  ]
    .filter((d): d is Exclude<typeof d, false | null> => !!d && d.ver)
    .slice(0, 4);

  // Lo que hay que hacer hoy, lo más urgente primero.
  const pendientesHoy = [
    pendientes && puede(a, "vender") ? { texto: `Responder ${pendientes === 1 ? "1 reserva" : `${pendientes} reservas`}`, detalle: "Los vecinos esperan tu respuesta", href: "/panel/reservas", urgente: true } : null,
    aRetirar && puede(a, "vender") ? { texto: `${aRetirar === 1 ? "1 reserva lista" : `${aRetirar} reservas listas`} para retirar`, detalle: "Tenelas a mano en el mostrador", href: "/panel/reservas" } : null,
    preguntas ? { texto: `Contestar ${preguntas === 1 ? "1 pregunta" : `${preguntas} preguntas`}`, detalle: "Te preguntaron por tus productos", href: "/panel/preguntas", urgente: true } : null,
    ...pasanHoy.map((p) => ({
      texto: `Hoy pasa ${p.nombre}`,
      detalle: p.pedir ? `Tenés ${p.pedir === 1 ? "1 producto" : `${p.pedir} productos`} para pedirle` : "No hay nada para pedirle",
      href: "/panel/reponer",
      urgente: p.pedir > 0,
    })),
    bajos.length && verReponer ? { texto: `Reponer ${bajos.length === 1 ? "1 producto" : `${bajos.length} productos`}`, detalle: sinStock ? `${sinStock} ya sin stock` : "Bajaron del mínimo", href: "/panel/reponer", urgente: sinStock > 0 } : null,
    porRevisar ? { texto: `Revisar el stock de ${porRevisar === 1 ? "1 producto" : `${porRevisar} productos`}`, detalle: sinConfirmar ? `${sinConfirmar} ya ${sinConfirmar === 1 ? "figura" : "figuran"} sin confirmar` : "Están por figurar sin confirmar", href: "/panel/productos/revisar" } : null,
    vencen?.length
      ? (() => {
          const vencidos = vencen.filter((v) => v.vence < h.fecha).length;
          return {
            texto: vencidos ? `Sacar ${vencidos === 1 ? "1 producto vencido" : `${vencidos} productos vencidos`}` : `${vencen.length === 1 ? "1 producto vence" : `${vencen.length} productos vencen`} esta semana`,
            detalle: vencidos ? (vencen.length > vencidos ? `Y ${vencen.length - vencidos} vencen esta semana` : "Ya pasó la fecha") : "Ponelos en oferta para venderlos antes",
            href: "/panel/vencimientos",
            urgente: vencidos > 0,
          };
        })()
      : null,
    debo && debo.vencidas + debo.enSemana
      ? {
          texto: debo.vencidas ? `Pagar a proveedores: ${plata(debo.vencido)} ya ${debo.vencidas === 1 ? "venció" : "vencieron"}` : `Pagar a proveedores: ${plata(debo.semana)} esta semana`,
          detalle: debo.vencidas && debo.enSemana ? `Y ${plata(debo.semana)} vencen en los próximos 7 días` : "Mirá a quién y cuándo",
          href: "/panel/compras/deudas",
          urgente: debo.vencidas > 0,
        }
      : null,
    pasados ? { texto: `Cobrar a ${pasados === 1 ? "1 cliente" : `${pasados} clientes`}`, detalle: "Pasaron su límite de cuenta corriente", href: "/panel/clientes?ver=deben", urgente: true } : null,
    viejos.length
      ? { texto: `Cobrar deudas viejas: ${viejos.length === 1 ? "1 cliente" : `${viejos.length} clientes`}`, detalle: `Deben ${plata(viejos.reduce((t, d) => t + d.saldo, 0))} hace más de ${DIAS_FIADO_VIEJO} días`, href: "/panel/clientes?ver=viejos", urgente: true }
      : null,
    resenas ? { texto: `Responder ${resenas === 1 ? "1 reseña" : `${resenas} reseñas`}`, detalle: "Contestar las opiniones suma confianza", href: "/panel/resenas" } : null,
    datosCaja && !conTurnos && !datosCaja.cerroHoy && validas.length ? { texto: "Cerrar la caja al terminar el día", detalle: `Efectivo esperado: ${plata(datosCaja.efectivo)}`, href: "/panel/caja" } : null,
  ].filter((x): x is { texto: string; detalle: string; href: string; urgente?: boolean } => !!x);

  // Guía para el que recién empieza (solo quien maneja el comercio).
  const pasos: Paso[] = puede(a, "comercio")
    ? [
        { texto: "Completar los datos del comercio", detalle: "Dirección, WhatsApp y logo, para que te encuentren", href: "/panel/comercio", hecho: !!(c.direccion && c.whatsapp && c.logo_url) },
        { texto: "Cargar tus productos", detalle: "Con precio y cantidad, o importalos de una planilla", href: "/panel/productos", hecho: todos.length > 0 },
        ...(verReponer ? [{ texto: "Poner el stock mínimo", detalle: "Así te avisamos antes de que se termine", href: "/panel/reponer", hecho: todos.some((p) => p.stock_minimo != null) }] : []),
        ...(verCompras ? [{ texto: "Sumar tus proveedores", detalle: "Con los días que pasan, para armar los pedidos", href: "/panel/compras", hecho: (proveedores ?? []).length > 0 }] : []),
        ...(verTareas ? [{ texto: "Elegir las tareas del día", detalle: "Hay sugeridas para empezar en un toque", href: "/panel/tareas", hecho: (tareas ?? []).length > 0 }] : []),
        ...(ver("mostrador") ? [{ texto: "Hacer la primera venta en el mostrador", detalle: "Tocás los productos y cobrás: el stock baja solo", href: "/panel/mostrador", hecho: (ventasTotales ?? 0) > 0 }] : []),
      ]
    : [];

  const nuevas = a.rol === "dueno" ? novedades(a.funciones, a.gestionDesde, c.rubro, a.locales.length > 1) : [];

  return (
    <>
      <Encabezado
        titulo={`Hola${a.usuario.nombre.split(" ")[0] ? `, ${a.usuario.nombre.split(" ")[0]}` : ""}`}
        detalle={`${ahora.toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", weekday: "long", day: "numeric", month: "long" }).replace(/^./, (x) => x.toUpperCase())}. Así viene el día en el local y en VeciRed.`}
        acciones={
          <>
            {puede(a, "vender") ? (
              <Link href="/panel/mostrador" className="boton flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">
                <IconoPanel nombre="mostrador" className="h-4 w-4" /> Nueva venta
              </Link>
            ) : null}
            {puede(a, "productos") ? (
              <Link href="/panel/productos?nuevo=1#nuevo" className="flex items-center gap-2 rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
                <IconoPanel nombre="caja" className="h-4 w-4" /> Cargar producto
              </Link>
            ) : null}
            {puede(a, "numeros") ? (
              <Link href="/panel/semana" className="flex items-center gap-2 rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
                <IconoPanel nombre="grafico" className="h-4 w-4" /> Resumen de la semana
              </Link>
            ) : null}
          </>
        }
      />

      {datosCaja?.sinCerrar ? (
        <Link href="/panel/caja" role="alert" className="mb-4 block rounded-xl border-l-4 border-naranja-vivo bg-naranja/15 px-3 py-2 text-sm text-marino hover:bg-naranja/25">
          <b>La caja no se cierra desde el {fechaCorta(datosCaja.desde)}.</b> Cerrala ahora: podés cerrar solo el día que quedó pendiente y ver cuánto entró cada día. <span className="font-semibold text-[#c2410c]">Ir a la caja →</span>
        </Link>
      ) : null}

      {a.enPrueba ? (
        <p className="mb-4 rounded-xl border-l-4 border-naranja bg-naranja/10 px-3 py-2 text-sm text-marino">
          <b>Este es el panel nuevo.</b> Ya tiene todo lo del panel de siempre, ordenado por tareas. Si algo no te cierra, contanos.
        </p>
      ) : null}

      {a.rol === "dueno" && a.funciones === null ? (
        <Link href="/panel/gestion" className="mb-4 block rounded-xl border-l-4 border-naranja-vivo bg-white px-3 py-2 text-sm text-marino shadow-sm hover:bg-naranja/10">
          <b>Armá tu gestión.</b> Elegí qué funciones usa tu comercio y escondé las que no te sirven. Ya te marcamos las de tu rubro. <span className="font-semibold text-[#c2410c]">Ir a Mi gestión →</span>
        </Link>
      ) : null}

      {nuevas.length ? (
        <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border-l-4 border-naranja-vivo bg-white px-3 py-2 text-sm text-marino shadow-sm">
          <p className="min-w-0 flex-1 basis-60">
            <b>Nuevo para tu comercio: {nuevas.map((m) => m.nombre).join(", ")}.</b> {nuevas[0].detalle}
          </p>
          <Link href="/panel/gestion" className="font-semibold text-[#c2410c] hover:underline">
            Prenderlo en Mi gestión →
          </Link>
          <form action={descartarNovedades}>
            <button className="text-xs text-marino/65 underline">Ahora no</button>
          </form>
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {datos.map((d) => (
          <Dato key={d.titulo} titulo={d.titulo} valor={d.valor} detalle={d.detalle} href={d.href} alerta={"alerta" in d ? d.alerta : undefined} />
        ))}
      </div>

      <PrimerosPasos comercio={c.id} pasos={pasos} />

      <div className={`mt-5 grid items-start gap-5 ${verTareas && deHoy.length ? "lg:grid-cols-[1fr_22rem]" : ""}`}>
        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">Para hoy</h2>
          {pendientesHoy.length ? (
            <ul className="mt-2 divide-y divide-marino/10">
              {pendientesHoy.map((x) => (
                <li key={x.texto}>
                  <Link href={x.href} className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-marino/5">
                    <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${x.urgente ? "bg-[#c2410c]" : "bg-marino/25"}`} aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{x.texto}</span>
                      <span className="block text-xs text-marino/60">{x.detalle}</span>
                    </span>
                    <span aria-hidden className="text-marino/40">
                      →
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 rounded-xl bg-[#15803d]/8 px-3 py-3 text-sm font-semibold text-[#15803d]">Todo al día: no hay nada pendiente. ✅</p>
          )}
        </section>

        {verTareas && deHoy.length ? (
          <section className="caja p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-base font-bold">Tareas del día</h2>
              <Link href="/panel/tareas" className="text-sm font-semibold text-[#c2410c] hover:underline">
                Ver todas
              </Link>
            </div>
            <div className="mt-2 flex items-center gap-3">
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-marino/10">
                <div className="h-full rounded-full bg-[#15803d]" style={{ width: `${porcTareas}%` }} />
              </div>
              <span className="text-sm font-semibold">
                {deHoy.length - faltan.length} de {deHoy.length}
              </span>
            </div>
            {faltan.length ? (
              <ul className="mt-3 space-y-1">
                {faltan.slice(0, 5).map((t) => (
                  <li key={t.id} className="flex items-center gap-2 text-sm">
                    <span className="h-4 w-4 shrink-0 rounded border-2 border-marino/30" aria-hidden />
                    <span className="min-w-0 flex-1 break-words">{t.texto}</span>
                  </li>
                ))}
                {faltan.length > 5 ? <li className="text-xs text-marino/60">y {faltan.length - 5} más</li> : null}
              </ul>
            ) : (
              <p className="mt-3 text-sm font-semibold text-[#15803d]">¡Hicieron todas las de hoy!</p>
            )}
          </section>
        ) : null}
      </div>

      {verNumeros && tot ? (
        <section className="caja mt-5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Desde que empezaste</h2>
            <Link href="/panel/estadisticas" className="text-sm font-semibold text-[#c2410c] hover:underline">
              Ver estadísticas
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(
              [
                ["Visitas", tot.total_vistas, sem?.total_vistas],
                ["Reservas", tot.total_reservas, sem?.total_reservas],
                ["Retiradas", tot.total_retiradas, sem?.total_retiradas],
                ["Valoración", tot.promedio_estrellas ? `${String(tot.promedio_estrellas).replace(".", ",")} ★ (${tot.total_resenas})` : "Sin reseñas", null],
              ] as const
            ).map(([t, v, ultimos]) => (
              <div key={t} className="border-l-2 border-naranja/70 pl-3">
                <p className="text-xs text-marino/65">{t}</p>
                <p className="mt-0.5 text-xl font-black">{typeof v === "number" ? v.toLocaleString("es-AR") : v}</p>
                {ultimos != null ? <p className="text-[11px] text-marino/55">+{Number(ultimos).toLocaleString("es-AR")} esta semana</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {puede(a, "productos") ? (
        <section className="caja mt-5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Últimos movimientos de stock</h2>
            <Link href="/panel/historial" className="text-sm font-semibold text-[#c2410c] hover:underline">
              Ver todo
            </Link>
          </div>
          {movimientos?.length ? (
            <ul className="mt-3 divide-y divide-marino/10">
              {movimientos.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className={`min-w-10 shrink-0 text-right font-black ${m.cantidad > 0 ? "text-[#15803d]" : "text-[#c2410c]"}`}>
                    {m.cantidad > 0 ? "+" : ""}
                    {textoCantidad(m.cantidad, m.unidad)}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{m.producto_nombre}</span>
                  <span className="shrink-0 text-xs text-marino/60">{MOTIVO[m.motivo] ?? m.motivo}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-marino/65">Todavía no hay movimientos. Cada venta, reserva o cambio de stock va a aparecer acá.</p>
          )}
        </section>
      ) : null}
    </>
  );
}
