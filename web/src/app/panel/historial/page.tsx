import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { HistorialStock, type Movimiento } from "@/components/gestion/historial-stock";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Historial de stock" };

export default async function PaginaHistorial() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "historial")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const { data } = await supabase
    .from("stock_movimientos")
    .select("id, producto_nombre, cantidad, unidad, stock_resultante, motivo, autor_id, creado_en")
    .eq("comercio_id", a.comercio.id)
    .order("creado_en", { ascending: false })
    .limit(300);
  const fecha = (f: string) =>
    new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <PartesSeccion acceso={a} actual="historial" />
      <Encabezado titulo="Historial de stock" detalle="Cada cambio de stock con su motivo: ventas en el local, reservas de VeciRed, devoluciones y cambios a mano." />
      <div className="caja p-4 sm:p-5">
        <HistorialStock
          movimientos={(data ?? []).map(
            (m): Movimiento => ({
              id: m.id,
              fecha: fecha(m.creado_en),
              producto: m.producto_nombre,
              cantidad: m.cantidad,
              unidad: m.unidad,
              quedo: m.stock_resultante,
              motivo: m.motivo,
              quien: !m.autor_id ? "Automático" : m.autor_id === a.usuario.id ? "Vos" : "Un vecino",
            }),
          )}
        />
      </div>
    </>
  );
}
