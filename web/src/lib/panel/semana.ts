import type { SupabaseClient } from "@supabase/supabase-js";
import { plata } from "@/lib/formato";
import { DIAS_FIADO_VIEJO, deudores } from "@/lib/panel/fiado";
import { hayQueReponer, nombreMedio } from "@/lib/panel/gestion";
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

export async function resumenSemana(supabase: Base, comercio: number, lunes: string) {
  const desde = inicioAR(lunes);
  const hasta = inicioAR(sumarDias(lunes, 7));
  const antes = inicioAR(sumarDias(lunes, -7));
  const hace30 = new Date(new Date(hasta).getTime() - 30 * DIA).toISOString();

  const [ventas, previas, reservas, costos, productos, movidos, cuenta, cierres, deuda] = await Promise.all([
    todas((d, h) =>
      supabase.from("ventas").select("total, medio_pago, venta_items(producto_id, nombre, cantidad, precio_unitario)").eq("comercio_id", comercio).is("anulada_en", null).gte("creada_en", desde).lt("creada_en", hasta).order("id").range(d, h),
    ),
    todas((d, h) => supabase.from("ventas").select("total").eq("comercio_id", comercio).is("anulada_en", null).gte("creada_en", antes).lt("creada_en", desde).order("id").range(d, h)),
    todas((d, h) =>
      supabase.from("reservas").select("cantidad, precio_unitario, descuento").eq("comercio_id", comercio).eq("estado", "retirada").gte("actualizada_en", desde).lt("actualizada_en", hasta).order("id").range(d, h),
    ),
    todas((d, h) => supabase.from("compra_items").select("producto_id, costo_unitario, compra:compras!inner(comercio_id)").eq("compra.comercio_id", comercio).order("id", { ascending: false }).range(d, h), 5000),
    todas((d, h) => supabase.from("productos").select("id, nombre, activo, modo, stock, stock_minimo").eq("comercio_id", comercio).order("id").range(d, h)),
    todas((d, h) => supabase.from("stock_movimientos").select("producto_id").eq("comercio_id", comercio).in("motivo", ["venta", "reserva"]).gte("creado_en", hace30).lt("creado_en", hasta).order("id").range(d, h)),
    todas((d, h) => supabase.from("cuenta_movimientos").select("tipo, monto").eq("comercio_id", comercio).in("tipo", ["fiado", "pago"]).gte("creado_en", desde).lt("creado_en", hasta).order("id").range(d, h)),
    supabase.from("caja_cierres").select("efectivo_esperado, efectivo_contado").eq("comercio_id", comercio).gte("hasta", desde).lt("hasta", hasta),
    deudores(supabase, comercio),
  ]);

  const suma = (xs: number[]) => xs.reduce((t, x) => t + x, 0);
  const vendido = suma(ventas.map((v) => Number(v.total)));
  const anterior = suma(previas.map((v) => Number(v.total)));

  const porMedio = new Map<string, number>();
  for (const v of ventas) porMedio.set(v.medio_pago, (porMedio.get(v.medio_pago) ?? 0) + Number(v.total));

  // Ganancia con el último costo cargado en Compras (solo lo que tiene costo).
  const costo = new Map<number, number>();
  for (const c of costos) if (c.producto_id && !costo.has(c.producto_id)) costo.set(c.producto_id, Number(c.costo_unitario));
  let conCosto = 0;
  let ganancia = 0;
  const porProducto = new Map<string, { nombre: string; unidades: number; total: number }>();
  for (const v of ventas)
    for (const i of v.venta_items) {
      const sub = Number(i.cantidad) * Number(i.precio_unitario);
      const k = i.producto_id ? `p${i.producto_id}` : `n${i.nombre}`;
      const x = porProducto.get(k) ?? { nombre: i.nombre, unidades: 0, total: 0 };
      porProducto.set(k, { nombre: x.nombre, unidades: x.unidades + Number(i.cantidad), total: x.total + sub });
      const cu = i.producto_id ? costo.get(i.producto_id) : undefined;
      if (cu != null) {
        conCosto += sub;
        ganancia += sub - cu * Number(i.cantidad);
      }
    }

  const salieron = new Set(movidos.map((m) => m.producto_id));
  const quietos = productos.filter((p) => p.activo && (p.modo !== "exacto" || (p.stock ?? 0) > 0) && !salieron.has(p.id));
  const deudas = [...deuda.values()];
  const viejas = deudas.filter((d) => d.dias >= DIAS_FIADO_VIEJO);
  const faltante = suma((cierres.data ?? []).map((c) => Math.min(0, Number(c.efectivo_contado) - Number(c.efectivo_esperado))));

  return {
    lunes,
    ventas: { total: vendido, cantidad: ventas.length, anterior, cambio: anterior ? Math.round(((vendido - anterior) / anterior) * 100) : null },
    porMedio: [...porMedio].sort((x, y) => y[1] - x[1]).map(([medio, total]) => ({ medio: nombreMedio(medio), total })),
    ganancia: conCosto ? { total: ganancia, margen: Math.round((ganancia / conCosto) * 100), sobre: conCosto } : null,
    masVendidos: [...porProducto.values()].sort((x, y) => y.unidades - x.unidades || y.total - x.total).slice(0, 5),
    reservas: { cantidad: reservas.length, total: suma(reservas.map((r) => (r.precio_unitario == null ? 0 : Math.max(0, Number(r.precio_unitario) * r.cantidad - Number(r.descuento ?? 0))))) },
    fiado: {
      fiadoSemana: suma(cuenta.filter((m) => m.tipo === "fiado").map((m) => Number(m.monto))),
      cobradoSemana: -suma(cuenta.filter((m) => m.tipo === "pago").map((m) => Number(m.monto))),
      teDeben: suma(deudas.map((d) => d.saldo)),
      clientes: deudas.length,
      viejos: viejas.length,
      viejoTotal: suma(viejas.map((d) => d.saldo)),
    },
    caja: { cierres: cierres.data?.length ?? 0, faltante: -faltante },
    reponer: productos.filter((p) => p.activo && hayQueReponer(p)).length,
    quietos: quietos.length,
  };
}

// El resumen en texto, para WhatsApp y para el mail.
export function textoSemana(s: Semana, comercio: string) {
  const l: string[] = [`*${comercio}* · semana ${nombreSemana(s.lunes)}`, ""];
  l.push(`Vendiste ${plata(s.ventas.total)} en ${s.ventas.cantidad} ${s.ventas.cantidad === 1 ? "venta" : "ventas"}${s.ventas.cambio != null ? ` (${s.ventas.cambio >= 0 ? "+" : ""}${s.ventas.cambio}% que la semana anterior)` : ""}.`);
  if (s.porMedio.length) l.push(s.porMedio.map((m) => `${m.medio}: ${plata(m.total)}`).join(" · "));
  if (s.ganancia) l.push(`Ganancia estimada: ${plata(s.ganancia.total)} (${s.ganancia.margen}%).`);
  if (s.reservas.cantidad) l.push(`Reservas de VeciRed retiradas: ${s.reservas.cantidad} (${plata(s.reservas.total)}).`);
  if (s.masVendidos.length) l.push("", "Lo más vendido:", ...s.masVendidos.map((p) => `• ${p.nombre}: ${p.unidades}`));
  l.push("");
  if (s.fiado.teDeben) l.push(`Te deben ${plata(s.fiado.teDeben)} (${s.fiado.clientes} ${s.fiado.clientes === 1 ? "cliente" : "clientes"})${s.fiado.viejos ? `; ${plata(s.fiado.viejoTotal)} hace más de ${DIAS_FIADO_VIEJO} días` : ""}.`);
  if (s.caja.faltante) l.push(`En los cierres de caja faltaron ${plata(s.caja.faltante)}.`);
  if (s.reponer) l.push(`Para reponer: ${s.reponer} ${s.reponer === 1 ? "producto" : "productos"}.`);
  if (s.quietos) l.push(`Sin ventas en 30 días: ${s.quietos} ${s.quietos === 1 ? "producto" : "productos"}.`);
  return l.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}
