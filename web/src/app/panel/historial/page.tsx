import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { HistorialStock, type Movimiento } from "@/components/gestion/historial-stock";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";

export const metadata: Metadata = { title: "Historial de stock" };

const DIA = 86_400_000;
const TOPE = 3000; // para que "Siempre" no se haga pesado en un local con mucho movimiento
const PERIODOS = { "7": "7 días", "30": "30 días", "90": "90 días", todo: "Siempre" } as const;
type Periodo = keyof typeof PERIODOS;

export default async function PaginaHistorial({ searchParams }: { searchParams: Promise<{ periodo?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "historial")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { periodo: elegido } = await searchParams;
  const periodo: Periodo = elegido && Object.hasOwn(PERIODOS, elegido) ? (elegido as Periodo) : "30";
  const ahora = new Date();
  const desde = periodo === "todo" ? "2000-01-01T00:00:00Z" : new Date(ahora.getTime() - Number(periodo) * DIA).toISOString();
  const supabase = await supabaseServidor();
  const { data } = await paginado(
    (d, h) =>
      supabase
        .from("stock_movimientos")
        .select("id, producto_nombre, cantidad, unidad, stock_resultante, motivo, autor_id, creado_en")
        .eq("comercio_id", a.comercio.id)
        .gte("creado_en", desde)
        .order("creado_en", { ascending: false })
        .order("id", { ascending: false })
        .range(d, h),
    TOPE,
  );
  const enAR = (f: Date, o: Intl.DateTimeFormatOptions) => f.toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", ...o });
  const esteAnio = enAR(ahora, { year: "numeric" });
  // El año solo cuando es otro.
  const fecha = (f: string) => {
    const d = new Date(f);
    return enAR(d, { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit", ...(enAR(d, { year: "numeric" }) === esteAnio ? {} : { year: "2-digit" }) });
  };
  return (
    <>
      <PartesSeccion acceso={a} actual="historial" />
      <Encabezado titulo="Historial de stock" detalle="Cada cambio de stock con su motivo: ventas en el local, reservas de VeciRed, devoluciones y cambios a mano." />
      <div className="caja p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Período">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <Link
              key={p}
              href={`/panel/historial?periodo=${p}`}
              scroll={false}
              aria-current={p === periodo ? "true" : undefined}
              className={`rounded-full border px-3 py-1.5 ${p === periodo ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}
            >
              {PERIODOS[p]}
            </Link>
          ))}
        </div>
        <HistorialStock
          vacio={
            periodo === "todo"
              ? "Todavía no hay cambios de stock anotados. Desde ahora queda registrado cada venta, reserva y cambio a mano."
              : `No hubo cambios de stock en los últimos ${PERIODOS[periodo]}. Tocá “Siempre” para ver los anteriores.`
          }
          pie={
            data.length >= TOPE
              ? `Se muestran los últimos ${TOPE.toLocaleString("es-AR")} cambios${periodo === "todo" ? "" : " de este período"}.`
              : periodo === "todo"
                ? "Se muestran todos los cambios."
                : `Se muestran los cambios de los últimos ${PERIODOS[periodo]}.`
          }
          movimientos={data.map(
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
