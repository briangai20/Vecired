import type { supabaseServidor } from "@/lib/supabase/servidor";

// Cuántas personas esperan cada producto agotado del comercio (nunca quiénes).
export async function esperasDe(supabase: Awaited<ReturnType<typeof supabaseServidor>>, comercio: number) {
  const { data } = await supabase.rpc("esperas_del_comercio", { p_comercio: comercio });
  return new Map((data ?? []).map((e) => [e.producto_id, e.cuantos]));
}

export const textoEsperan = (n: number) => (n === 1 ? "🔔 1 persona lo espera" : `🔔 ${n} personas lo esperan`);
