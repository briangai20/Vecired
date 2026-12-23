import type { SupabaseClient } from "@supabase/supabase-js";
import { plata } from "@/lib/formato";
import { masVendidos, resumenVentas, ultimosCostos } from "@/lib/panel/consultas";
import { DIAS_FIADO_VIEJO, deudores } from "@/lib/panel/fiado";
import { hayQueReponer, nombreMedio } from "@/lib/panel/gestion";
import { usaFuncion } from "@/lib/panel/modulos";
import { textoCantidad } from "@/lib/panel/peso";
import type { Database } from "@/lib/supabase/tipos";
import { todas } from "@/lib/supabase/todas";

// Resumen de una semana (de lunes a domingo, en hora de Argentina) para el
// dueño: lo que vendió, cuánto ganó, quién debe, qué reponer y qué no se mueve.
// Lo usan la pantalla /panel/semana y el aviso de los lunes (api/resumen-semanal).

type Base = SupabaseClient<Database>;
const DIA = 86_400_000;
const HORA_AR = 3 * 3_600_000;

// El lunes (AAAA-MM-DD) de la semana de una fecha.
export function lunesDe(fecha: string) {
  const d = new Date(`${fecha}T12:00:00Z`);
  const corrimiento = (d.getUTCDay() + 6) % 7; // lunes = 0
  return new Date(d.getTime() - corrimiento * DIA).toISOString().slice(0, 10);
}
export const sumarDias = (fecha: string, n: number) => new Date(new Date(`${fecha}T12:00:00Z`).getTime() + n * DIA).toISOString().slice(0, 10);
const inicioAR = (fecha: string) => new Date(new Date(`${fecha}T00:00:00Z`).getTime() + HORA_AR).toISOString();

export function nombreSemana(lunes: string) {
  const f = (x: string, mes: boolean) => new Date(`${x}T12:00:00Z`).toLocaleDateString("es-AR", { day: "numeric", ...(mes ? { month: "long" } : {}), timeZone: "UTC" });
  const domingo = sumarDias(lunes, 6);
  const mismoMes = lunes.slice(0, 7) === domingo.slice(0, 7);
  return `del ${f(lunes, !mismoMes)} al ${f(domingo, true)}`;
}

export type Semana = Awaited<ReturnType<typeof resumenSemana>>;

// funciones: las que usa el comercio (Mi gestión); lo apagado va en cero, así no se nombra.
export async function resumenSemana(supabase: Base, comercio: number, lunes: string, funciones: string[] | null = null) {
  const usa = (id: string) => usaFuncion(funciones, id);
  const desde = inicioAR(lunes);
  const hasta = inicioAR(sumarDias(lunes, 7));
  const antes = inicioAR(sumarDias(lunes, -7));
  const hace30 = new Date(new Date(hasta).getTime() - 30 * DIA).toISOString();

  const [ventas, previas, reservas, costo, productos, movidos, cuenta, cierres, deuda, vencen] = await Promise.all([
    // Las ventas de la semana y de la anterior: las suma la base.
    resumenVentas(supabase, comercio, desde, hasta),
    resumenVentas(supabase, comercio, antes, desde),
    todas((d, h) =>
      supabase.from("reservas").select("cantidad, precio_unitario, descuento").eq("comercio_id", comercio).eq("estado", "retirada").gte("actualizada_en", desde).lt("actualizada_en", hasta).order("id").range(d, h),
    ),
    ultimosCostos(supabase, comercio),
    todas((d, h) => supabase.from("productos").select("id, nombre, activo, modo, stock, stock_minimo, unidad").eq("comercio_id", comercio).order("id").range(d, h)),
    todas((d, h) => supabase.from("stock_movimientos").select("producto_id").eq("comercio_id", comercio).in("motivo", ["venta", "reserva"]).gte("creado_en", hace30).lt("creado_en", hasta).order("id").range(d, h)),
    todas((d, h) => supabase.from("cuenta_movimientos").select("tipo, monto").eq("comercio_id", comercio).in("tipo", ["fiado", "pago"]).gte("creado_en", desde).lt("creado_en", hasta).order("id").range(d, h)),
    supabase.from("caja_cierres").select("efectivo_esperado, efectivo_contado").eq("comercio_id", comercio).gte("hasta", desde).lt("hasta", hasta),
    deudores(supabase, comercio),
    // Lo vencido sin sacar y lo que vence la semana que sigue.
    supabase.from("vencimientos").select("id", { count: "exact", head: true }).eq("comercio_id", comercio).is("retirado_en", null).lte("vence", sumarDias(lunes, 13)),
  ]);

  const suma = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
  const vendido = ventas.total;
  const anterior = previas.total;

  // Ganancia con el último costo cargado en Compras (solo lo que tiene costo).
  let conCosto = 0;
  let ganancia = 0;
  for (const p of ventas.productos) {
    const cu = p.productoId ? costo.get(p.productoId) : undefined;
    if (cu != null) {
      conCosto += p.vendido;
      ganancia += p.vendido - cu * p.unidades;
    }
  }

  const unidad = new Map(productos.map((p) => [p.id, p.unidad]));
  const salieron = new Set(movidos.map((m) => m.producto_id));
  const quietos = productos.filter((p) => p.activo && (p.modo !== "exacto" || (p.stock ?? 0) > 0) && !salieron.has(p.id));
  const deudas = usa("clientes") ? [...deuda.values()] : [];
  const viejas = deudas.filter((d) => d.dias >= DIAS_FIADO_VIEJO);
  const faltante = suma((cierres.data ?? []).map((c) => Math.min(0, Number(c.efectivo_contado) - Number(c.efectivo_esperado))));

  return {
    lunes,
    ventas: { total: vendido, cantidad: ventas.cantidad, devuelto: ventas.devuelto, anterior, cambio: anterior ? Math.round(((vendido - anterior) / anterior) * 100) : null },
    porMedio: ventas.porMedio.filter((m) => m.total > 0).map((m) => ({ medio: nombreMedio(m.medio), total: m.total })),
    ganancia: conCosto ? { total: ganancia, margen: Math.round((ganancia / conCosto) * 100), sobre: conCosto } : null,
    masVendidos: masVendidos(ventas.productos.filter((p) => p.unidades > 0), 5).map((p) => ({ nombre: p.nombre, unidades: p.unidades, unidad: p.productoId ? unidad.get(p.productoId) : undefined, total: p.vendido })),
    reservas: { cantidad: reservas.length, total: suma(reservas.map((r) => (r.precio_unitario == null ? 0 : Math.max(0, Number(r.precio_unitario) * r.cantidad - Number(r.descuento ?? 0))))) },
    fiado: {
      fiadoSemana: suma(cuenta.filter((m) => m.tipo === "fiado").map((m) => Number(m.monto))),
      cobradoSemana: -suma(cuenta.filter((m) => m.tipo === "pago").map((m) => Number(m.monto))) || 0, // sin "−0"
      teDeben: suma(deudas.map((d) => d.saldo)),
      clientes: deudas.length,
      viejos: viejas.length,
      viejoTotal: suma(viejas.map((d) => d.saldo)),
    },
    caja: { cierres: cierres.data?.length ?? 0, faltante: -faltante },
    reponer: usa("compras") ? productos.filter((p) => p.activo && hayQueReponer(p)).length : 0,
    quietos: quietos.length,
    vencen: usa("vencimientos") ? (vencen.count ?? 0) : 0,
  };
}

// El resumen en texto, para WhatsApp y para el mail.
export function textoSemana(s: Semana, comercio: string) {
  const l: string[] = [`*${comercio}* · semana ${nombreSemana(s.lunes)}`, ""];
  l.push(`Vendiste ${plata(s.ventas.total)} en ${s.ventas.cantidad} ${s.ventas.cantidad === 1 ? "venta" : "ventas"}${s.ventas.cambio != null ? ` (${s.ventas.cambio >= 0 ? "+" : ""}${s.ventas.cambio}% que la semana anterior)` : ""}.`);
  if (s.ventas.devuelto) l.push(`Ya descontadas las devoluciones: ${plata(s.ventas.devuelto)}.`);
  if (s.porMedio.length) l.push(s.porMedio.map((m) => `${m.medio}: ${plata(m.total)}`).join(" · "));
  if (s.ganancia) l.push(`Ganancia estimada: ${plata(s.ganancia.total)} (${s.ganancia.margen}%).`);
  if (s.reservas.cantidad) l.push(`Reservas de VeciRed retiradas: ${s.reservas.cantidad} (${plata(s.reservas.total)}).`);
  if (s.masVendidos.length) l.push("", "Lo más vendido:", ...s.masVendidos.map((p) => `• ${p.nombre}: ${textoCantidad(p.unidades, p.unidad)}`));
  l.push("");
  if (s.fiado.teDeben) l.push(`Te deben ${plata(s.fiado.teDeben)} (${s.fiado.clientes} ${s.fiado.clientes === 1 ? "cliente" : "clientes"})${s.fiado.viejos ? `; ${plata(s.fiado.viejoTotal)} hace más de ${DIAS_FIADO_VIEJO} días` : ""}.`);
  if (s.caja.faltante) l.push(`En los cierres de caja faltaron ${plata(s.caja.faltante)}.`);
  if (s.reponer) l.push(`Para reponer: ${s.reponer} ${s.reponer === 1 ? "producto" : "productos"}.`);
  if (s.vencen) l.push(`Para revisar en Vencimientos: ${s.vencen} ${s.vencen === 1 ? "producto vencido o por vencer" : "productos vencidos o por vencer"}.`);
  if (s.quietos) l.push(`Sin ventas en 30 días: ${s.quietos} ${s.quietos === 1 ? "producto" : "productos"}.`);
  return l.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
