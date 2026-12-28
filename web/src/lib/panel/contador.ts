import type { SupabaseClient } from "@supabase/supabase-js";
import { esNotaCredito } from "@/lib/arca/tipos";
import { reservasRetiradas, resumenVentas } from "@/lib/panel/consultas";
import { correrMes, inicioMes } from "@/lib/panel/ganancia-mes";
import type { Database } from "@/lib/supabase/tipos";
import { todas } from "@/lib/supabase/todas";

// Lo que lleva la carpeta del contador de un mes ("2026-12"). Sirve con el
// cliente del usuario (el panel) o con el de administrador (el enlace del
// contador, después de controlar que siga vigente: contador-acceso.ts).

type Cliente = SupabaseClient<Database>;

// Los comprobantes van en el mes de su fecha; si no la tienen, en el que se cargaron.
export function comprasDelMes(supabase: Cliente, comercio: number, mes: string) {
  const sig = correrMes(mes, 1);
  return todas((d, h) =>
    supabase
      .from("compras")
      .select("id, remito, comprobante, numero, fecha, creada_en, neto, iva, otros_impuestos, descuento, total, total_factura, pago, vence_pago, proveedor:proveedores(nombre, razon_social, cuit)")
      .eq("comercio_id", comercio)
      .or(`and(fecha.gte.${mes}-01,fecha.lt.${sig}-01),and(fecha.is.null,creada_en.gte.${inicioMes(mes)},creada_en.lt.${inicioMes(sig)})`)
      .order("id")
      .range(d, h),
  );
}

// Solo las que valen: emitidas en ARCA de verdad, no las de prueba.
export function facturasDelMes(supabase: Cliente, comercio: number, mes: string) {
  return todas((d, h) =>
    supabase
      .from("facturas")
      .select("id, tipo, punto_venta, numero, fecha, total, doc_tipo, doc_nro, receptor_nombre, cae, cae_vence, neto, iva, exento")
      .eq("comercio_id", comercio)
      .eq("estado", "emitida")
      .eq("entorno", "produccion")
      .gte("fecha", `${mes}-01`)
      .lt("fecha", `${correrMes(mes, 1)}-01`)
      .order("id")
      .range(d, h),
  );
}

export function pagosDelMes(supabase: Cliente, comercio: number, mes: string) {
  return todas((d, h) =>
    supabase
      .from("proveedor_cuenta")
      .select("id, proveedor_id, monto, medio_pago, caja_id, nota, creado_en")
      .eq("comercio_id", comercio)
      .eq("tipo", "pago")
      .gte("creado_en", inicioMes(mes))
      .lt("creado_en", inicioMes(correrMes(mes, 1)))
      .order("id")
      .range(d, h),
  );
}

export async function gastosDelMes(supabase: Cliente, comercio: number, mes: string) {
  const { data } = await supabase.from("gastos_mes").select("concepto, monto").eq("comercio_id", comercio).eq("mes", `${mes}-01`).order("id");
  return data ?? [];
}

const signo = (tipo: number) => (esNotaCredito(tipo) ? -1 : 1);
const suma = (xs: number[]) => Math.round(xs.reduce((t, x) => t + x, 0) * 100) / 100;

export const sumarFacturas = (fs: { tipo: number; total: number }[]) => suma(fs.map((f) => signo(f.tipo) * Number(f.total)));
// El IVA de las facturas A y B (las C no lo discriminan).
export const sumarIVA = (fs: { tipo: number; iva: number | null }[]) => suma(fs.map((f) => signo(f.tipo) * Number(f.iva ?? 0)));
export function sumarCompras(cs: { total: number; total_factura: number | null; iva: number | null; comprobante: string | null }[]) {
  return {
    cantidad: cs.length,
    total: suma(cs.map((c) => Number(c.total_factura ?? c.total))),
    iva: suma(cs.map((c) => Number(c.iva ?? 0))),
    // Un remito o una compra sin comprobante no le sirven al contador.
    sinFactura: cs.filter((c) => !c.comprobante?.startsWith("factura")).length,
  };
}

export type CarpetaMes = Awaited<ReturnType<typeof carpetaDelMes>>;

export async function carpetaDelMes(supabase: Cliente, comercio: number, mes: string) {
  const desde = inicioMes(mes);
  const hasta = inicioMes(correrMes(mes, 1));
  const [ventas, reservas, compras, facturas, gastos, caja] = await Promise.all([
    resumenVentas(supabase, comercio, desde, hasta),
    reservasRetiradas(supabase, comercio, desde),
    comprasDelMes(supabase, comercio, mes),
    facturasDelMes(supabase, comercio, mes),
    gastosDelMes(supabase, comercio, mes),
    todas((d, h) => supabase.from("caja_movimientos").select("monto").eq("comercio_id", comercio).eq("tipo", "gasto").eq("es_mercaderia", false).gte("creado_en", desde).lt("creado_en", hasta).order("id").range(d, h)),
  ]);
  const retiradas = reservas.filter((r) => r.en < hasta);
  return {
    ventas: { cantidad: ventas.cantidad, total: ventas.total, porMedio: ventas.porMedio },
    reservas: { cantidad: retiradas.length, total: suma(retiradas.map((r) => r.vendido)) },
    compras: sumarCompras(compras),
    facturas: { cantidad: facturas.length, total: sumarFacturas(facturas), iva: sumarIVA(facturas) },
    gastos: { cantidad: gastos.length + caja.length, total: suma([...gastos, ...caja].map((g) => Number(g.monto))) },
  };
}

// El mes que se pide en la dirección; si no es válido, el que recién terminó
// (o el actual, si el comercio es más nuevo que eso).
export function mesDeCarpeta(pedido: string | undefined, actual: string, alta: string) {
  const primero = alta < actual ? alta : actual;
  if (pedido && /^20\d\d-(0[1-9]|1[0-2])$/.test(pedido) && pedido >= primero && pedido <= actual) return pedido;
  const pasado = correrMes(actual, -1);
  return pasado >= primero ? pasado : actual;
}
