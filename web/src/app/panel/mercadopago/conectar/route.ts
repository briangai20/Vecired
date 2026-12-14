import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accesoPanel } from "@/lib/panel/acceso";
import { mpListo, urlAutorizacion } from "@/lib/mercadopago/api";
import { parPKCE } from "@/lib/mercadopago/piezas";

// Botón "Conectar Mercado Pago": manda al dueño a autorizar a VeciRed en su
// cuenta. Lo que hace falta para la vuelta queda en una cookie de 10 minutos.
export async function GET(req: Request) {
  const volver = (error: string) => NextResponse.redirect(new URL(`/panel/mercadopago?error=${encodeURIComponent(error)}`, req.url));
  const r = await accesoPanel();
  if ("falta" in r) return NextResponse.redirect(new URL("/panel", req.url));
  if (r.acceso.rol !== "dueno") return volver("Solo el dueño del comercio puede conectar Mercado Pago.");
  if (!mpListo()) return volver("La conexión con Mercado Pago todavía no está habilitada en VeciRed.");
  const estado = randomBytes(16).toString("hex");
  const { verificador, desafio } = parPKCE();
  (await cookies()).set("mp_oauth", JSON.stringify({ estado, verificador, comercio: r.acceso.comercio.id }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/panel/mercadopago",
    maxAge: 600,
  });
  return NextResponse.redirect(urlAutorizacion(estado, desafio));
}
