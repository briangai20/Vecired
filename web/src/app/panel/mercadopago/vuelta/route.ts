import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { accesoPanel } from "@/lib/panel/acceso";
import { canjearCodigo, comercioParaMP, cuentaPermitida, ErrorMP, guardarConexion, mpListo } from "@/lib/mercadopago/api";

// Vuelta desde Mercado Pago después de que el dueño autorizó (o no) a VeciRed.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const ir = (q: string) => NextResponse.redirect(new URL(`/panel/mercadopago?${q}`, req.url));
  const error = (texto: string) => ir(`error=${encodeURIComponent(texto)}`);
  const tarro = await cookies();
  const guardado = tarro.get("mp_oauth")?.value;
  tarro.delete({ name: "mp_oauth", path: "/panel/mercadopago" });

  const codigo = url.searchParams.get("code");
  if (!codigo) return error("No se conectó: en Mercado Pago no se autorizó a VeciRed.");
  let datos: { estado: string; verificador: string; comercio: number };
  try {
    datos = JSON.parse(guardado ?? "");
  } catch {
    return error("Pasó mucho tiempo o se abrió en otro navegador. Tocá “Conectar” de nuevo.");
  }
  if (!datos?.estado || datos.estado !== url.searchParams.get("state")) return error("La conexión no coincide. Tocá “Conectar” de nuevo.");

  const r = await accesoPanel();
  if ("falta" in r) return NextResponse.redirect(new URL("/panel", req.url));
  if (r.acceso.rol !== "dueno" || r.acceso.comercio.id !== datos.comercio) return error("Solo el dueño del comercio puede conectar Mercado Pago.");
  if (!mpListo()) return error("La conexión con Mercado Pago todavía no está habilitada en VeciRed.");

  try {
    const t = await canjearCodigo(codigo, datos.verificador);
    if (!(await cuentaPermitida(t.access_token))) return error("Esa no es una cuenta de prueba, así que no se conectó. Entrá con el Vendedor de prueba.");
    await guardarConexion(await comercioParaMP(r.acceso.comercio), t, r.acceso.usuario.id);
  } catch (e) {
    console.error("[mercadopago] no se pudo conectar", e instanceof ErrorMP ? e.datos : e);
    return error("Mercado Pago no dejó terminar la conexión. Probá de nuevo en unos minutos.");
  }
  return ir("conectada=1");
}
