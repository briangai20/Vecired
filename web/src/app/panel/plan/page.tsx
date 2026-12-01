import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { PLANES, SECCIONES, type Plan } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Plan" };

const INCLUYE: Record<Plan, string[]> = {
  comun: ["Tu comercio y tus productos en VeciRed", "Reservas, carrito y Retiro ya", "Venta de mostrador", "Stock al día con historial", "Ofertas, preguntas y reseñas"],
  pro: ["Todo lo del Plan común", "Compras y proveedores", "Qué reponer", "Reportes, ventas y caja", "Equipo con permisos para cada persona"],
};

// Plan del comercio (solo lo ve el dueño). Durante el piloto, todo incluido y sin cobrar.
export default async function PaginaPlan() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "plan")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} />;
  return (
    <>
      <Encabezado titulo="Tu plan" detalle="Qué incluye cada plan. Solo vos, como dueño, ves esta parte." />
      {a.enPrueba ? (
        <p className="mb-4 rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          <b>Estás en el piloto:</b> tenés todo el {PLANES.pro.nombre} gratis. Te vamos a avisar antes de empezar a cobrar.
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-2">
        {(Object.keys(PLANES) as Plan[]).map((p) => (
          <div key={p} className={`caja p-5 ${a.plan === p ? "ring-2 ring-naranja" : ""}`}>
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-black">{PLANES[p].nombre}</h2>
              {a.plan === p ? <span className="rounded-full bg-naranja px-2.5 py-0.5 text-xs font-bold text-white">Tu plan</span> : null}
            </div>
            <p className="mt-1 text-2xl font-black">
              $ {PLANES[p].precio.toLocaleString("es-AR")} <span className="text-sm font-normal text-marino/60">por mes</span>
            </p>
            <p className="mt-1 text-sm text-marino/70">{PLANES[p].resumen}</p>
            <ul className="mt-3 space-y-1.5 text-sm">
              {INCLUYE[p].map((x) => (
                <li key={x} className="flex gap-2">
                  <span aria-hidden className="text-[#15803d]">✓</span>
                  {x}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-marino/60">Precios de referencia: todavía no se cobra ningún plan.</p>
    </>
  );
}
