import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { armarPlanilla } from "@/lib/panel/planilla";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";

// Baja la planilla de Excel de un mes (/panel/caja/planilla?mes=2026-11).
// La ven los que pueden ver "Ventas y caja".
export async function GET(pedido: Request) {
  const r = await accesoPanel();
  if ("falta" in r) return new Response("Tu sesión venció. Volvé a ingresar.", { status: 401 });
  const a = r.acceso;
  if (estadoSeccion(a, SECCIONES.find((s) => s.id === "caja")!) !== "ok") return new Response("No tenés acceso a Ventas y caja.", { status: 403 });
  const mes = new URL(pedido.url).searchParams.get("mes") ?? "";
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(mes)) return new Response("Elegí un mes válido.", { status: 400 });
  const archivo = await armarPlanilla(await supabaseServidor(), { id: a.comercio.id, nombre: a.comercio.nombre }, mes);
  const nombre = `VeciRed ${a.comercio.nombre} ${mes}`.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w -]/g, "").trim().replace(/\s+/g, "-");
  return new Response(new Uint8Array(archivo), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
