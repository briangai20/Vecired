import { abrirCarpeta } from "@/lib/panel/contador-acceso";
import { esMes } from "@/lib/panel/ganancia-mes";
import { armarPlanilla, respuestaPlanilla } from "@/lib/panel/planilla";

// El Excel de un mes, para el contador (/contador/<clave>/planilla?mes=2026-12).
export async function GET(pedido: Request, { params }: { params: Promise<{ clave: string }> }) {
  const mes = new URL(pedido.url).searchParams.get("mes") ?? undefined;
  if (!esMes(mes)) return new Response("Elegí un mes válido.", { status: 400 });
  const r = await abrirCarpeta((await params).clave, pedido.headers.get("user-agent"));
  if (!r) return new Response("Este enlace no funciona. Pedile uno nuevo al comercio.", { status: 404 });
  return respuestaPlanilla(await armarPlanilla(r.db, r.comercio, mes, { sinClientes: true }), r.comercio.nombre, mes);
}
