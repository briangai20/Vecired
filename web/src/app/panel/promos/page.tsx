import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import type { Promo } from "@/lib/panel/promos-mostrador";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { Promos } from "./promos";

export const metadata: Metadata = { title: "Promos del mostrador" };

// Promos del mostrador (supabase/56_promos.sql): 2x1, 2da al %, combos y
// descuentos por medio de pago, día o monto. Se aplican solas al cobrar.
export default async function PaginaPromos() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "promos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: promos }, { data: items }, { data: productos }] = await Promise.all([
    supabase.from("promos").select("*").eq("comercio_id", a.comercio.id).order("creada_en"),
    supabase.from("promo_items").select("promo_id, producto_id, cantidad").eq("comercio_id", a.comercio.id).order("producto_id"),
    paginado((d, h) => supabase.from("productos").select("id, nombre, precio").eq("comercio_id", a.comercio.id).order("nombre").order("id").range(d, h)),
  ]);

  return (
    <>
      <PartesSeccion acceso={a} actual="promos" />
      <Encabezado
        titulo="Promos del mostrador"
        detalle="2x1, la 2da al 50 %, combos o un descuento por pagar en efectivo o ciertos días. Se aplican solas al cobrar en el mostrador, y si hay varias para un producto, se usa la que más le conviene al cliente."
      />
      <Promos
        promos={(promos ?? []).map(
          (p): Promo & { activa: boolean } => ({
            id: p.id,
            nombre: p.nombre,
            tipo: p.tipo,
            producto: p.producto_id,
            modo: p.modo,
            lleva: p.lleva,
            paga: p.paga,
            porcentaje: p.porcentaje,
            precio: p.precio == null ? null : Number(p.precio),
            items: (items ?? []).filter((i) => i.promo_id === p.id).map((i) => ({ producto: i.producto_id, cantidad: i.cantidad })),
            medios: p.medios,
            dias: p.dias,
            minimo: Number(p.minimo),
            hasta: p.hasta,
            activa: p.activa,
          }),
        )}
        productos={(productos ?? []).map((p) => ({ id: p.id, nombre: p.nombre, precio: p.precio == null ? null : Number(p.precio) }))}
      />
    </>
  );
}
