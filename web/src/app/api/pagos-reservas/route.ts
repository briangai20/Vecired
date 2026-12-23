import { revisarPagos } from "@/lib/mercadopago/reservas";

// Tarea automática (vercel.json): revisa los pagos retenidos de las reservas.
export const maxDuration = 300;

export async function GET(pedido: Request) {
  const clave = process.env.CRON_SECRET;
  if (!clave) return Response.json({ error: "Falta CRON_SECRET" }, { status: 503 });
  if (pedido.headers.get("authorization") !== `Bearer ${clave}`) return Response.json({ error: "No autorizado" }, { status: 401 });
  return Response.json(await revisarPagos());
}
