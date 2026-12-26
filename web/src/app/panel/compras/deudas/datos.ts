import type { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";

// Las compras que quedaron a pagar y los pagos y deudas anotados (de uno o de
// todos los proveedores). Las cuentas las hace lib/panel/deudas.ts.
export async function traerDeudas(supabase: Awaited<ReturnType<typeof supabaseServidor>>, comercio: number, proveedor?: number) {
  const [{ data: compras }, { data: movimientos }] = await Promise.all([
    paginado((d, h) => {
      const q = supabase
        .from("compras")
        .select("id, proveedor_id, total, total_factura, comprobante, numero, remito, fecha, creada_en, pago, vence_pago")
        .eq("comercio_id", comercio)
        .or("pago.eq.cuenta_corriente,vence_pago.not.is.null");
      return (proveedor ? q.eq("proveedor_id", proveedor) : q).order("id").range(d, h);
    }),
    paginado((d, h) => {
      const q = supabase.from("proveedor_cuenta").select("id, proveedor_id, tipo, monto, medio_pago, compra_id, deuda_id, vence, nota, creado_en").eq("comercio_id", comercio);
      return (proveedor ? q.eq("proveedor_id", proveedor) : q).order("id", { ascending: false }).range(d, h);
    }),
  ]);
  return { compras: compras ?? [], movimientos: movimientos ?? [] };
}
