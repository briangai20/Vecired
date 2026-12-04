import { avisarResumenSemanal } from "@/lib/avisos";

// Lo llama el cron de Vercel los lunes a las 8 de Argentina (ver vercel.json).
// Vercel manda "Authorization: Bearer <CRON_SECRET>"; sin esa clave cargada en
// Vercel no se manda nada (así nadie de afuera puede disparar los mails).
export const maxDuration = 300;

export async function GET(pedido: Request) {
  const clave = process.env.CRON_SECRET;
  if (!clave) return Response.json({ error: "Falta CRON_SECRET" }, { status: 503 });
  if (pedido.headers.get("authorization") !== `Bearer ${clave}`) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await avisarResumenSemanal());
}
