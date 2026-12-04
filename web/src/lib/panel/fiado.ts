import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/tipos";
import { plata } from "@/lib/formato";
import { todas } from "@/lib/supabase/todas";

// Sirve con el cliente del usuario o con el de administrador (resumen de los lunes).
type Cliente = SupabaseClient<Database>;

// A partir de cuántos días una deuda se considera vieja (hay que cobrarla).
export const DIAS_FIADO_VIEJO = 30;
const DIA = 86_400_000;

// Desde cuándo debe: la fecha del fiado más viejo que todavía no se pagó. Los
// pagos cancelan primero lo más antiguo (como se cobra en la práctica).
export function deudaDesde(movs: { monto: number; creado_en: string }[]): string | null {
  const pendientes: { monto: number; fecha: string }[] = [];
  let aFavor = 0;
  for (const m of [...movs].sort((a, b) => a.creado_en.localeCompare(b.creado_en))) {
    let n = Number(m.monto);
    if (n > 0) {
      // Si tenía saldo a favor, primero se usa eso.
      const usa = Math.min(aFavor, n);
      aFavor -= usa;
      n -= usa;
      if (n > 0) pendientes.push({ monto: n, fecha: m.creado_en });
    } else {
      let paga = -n;
      while (paga > 0 && pendientes.length) {
        const p = pendientes[0];
        const usa = Math.min(p.monto, paga);
        p.monto -= usa;
        paga -= usa;
        if (p.monto <= 0.005) pendientes.shift();
      }
      aFavor += paga;
    }
  }
  return pendientes[0]?.fecha ?? null;
}

export const diasDesde = (fecha: string, ahora = Date.now()) => Math.floor((ahora - new Date(fecha).getTime()) / DIA);

// Los que deben, con cuánto y desde cuándo.
export async function deudores(supabase: Cliente, comercio: number) {
  const saldos = await todas((d, h) => supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", comercio).gt("saldo", 0).order("cliente_id").range(d, h));
  const ids = saldos.map((s) => s.cliente_id);
  // De a 200 clientes por consulta (la lista va en la dirección de la consulta).
  const tandas = Array.from({ length: Math.ceil(ids.length / 200) }, (_, i) => ids.slice(i * 200, i * 200 + 200));
  const movs = (
    await Promise.all(
      tandas.map((t) => todas((d, h) => supabase.from("cuenta_movimientos").select("cliente_id, monto, creado_en").eq("comercio_id", comercio).in("cliente_id", t).order("id").range(d, h))),
    )
  ).flat();
  const porCliente = new Map<number, { monto: number; creado_en: string }[]>();
  for (const m of movs) porCliente.set(m.cliente_id, [...(porCliente.get(m.cliente_id) ?? []), { monto: Number(m.monto), creado_en: m.creado_en }]);
  return new Map(
    saldos.map((s) => {
      const desde = deudaDesde(porCliente.get(s.cliente_id) ?? []);
      return [s.cliente_id, { saldo: Number(s.saldo), desde, dias: desde ? diasDesde(desde) : 0 }];
    }),
  );
}

// Mensaje para recordarle el fiado a un cliente por WhatsApp (clientes/recordar.tsx).
const fechaLarga = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long" });

export type Tono = "amable" | "firme";

export function mensajeFiado(d: { nombre: string; comercio: string; saldo: number; desde: string | null; dias: number; alias: string; tono: Tono }) {
  const nombre = d.nombre.trim().split(/\s+/)[0] ?? "";
  const desde = d.desde ? ` desde el ${fechaLarga(d.desde)}` : "";
  const alias = d.alias.trim() ? `\nSi te queda más cómodo transferir, el alias es ${d.alias.trim()}.` : "";
  if (d.tono === "firme")
    return `Hola ${nombre}, te escribo de ${d.comercio}. Tenés un saldo pendiente de ${plata(d.saldo)}${desde}${d.dias > 1 ? ` (hace ${d.dias} días)` : ""}. ¿Me decís cuándo podés pasar a cancelarlo?${alias}\nGracias.`;
  return `¡Hola ${nombre}! ¿Cómo andás? Te escribo de ${d.comercio}. Te paso el saldo de tu cuenta: son ${plata(d.saldo)}${desde}. Cuando puedas, pasá a abonarlo.${alias}\n¡Gracias!`;
}
