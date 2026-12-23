import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { ultimosCostos } from "@/lib/panel/consultas";
import type { Receta } from "@/lib/panel/recetas";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { Recetas } from "./recetas";

export const metadata: Metadata = { title: "Recetas" };

// Recetas e insumos (supabase/63_recetas_e_insumos.sql): qué lleva cada cosa
// que se prepara en el local, cuánto cuesta y, si se elabora antes, anotar la tanda.
export default async function PaginaRecetas() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "recetas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: recetas }, { data: items }, { data: tandas }, costos] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, precio, stock, unidad, modo").eq("comercio_id", a.comercio.id).order("nombre").order("id").range(d, h)),
    paginado((d, h) => supabase.from("recetas").select("producto_id, forma, rinde").eq("comercio_id", a.comercio.id).order("producto_id").range(d, h)),
    paginado((d, h) => supabase.from("receta_items").select("producto_id, insumo_id, cantidad").eq("comercio_id", a.comercio.id).order("producto_id").order("insumo_id").range(d, h)),
    supabase.from("elaboraciones").select("id, producto_nombre, cantidad, unidad, costo, creada_en, anulada_en").eq("comercio_id", a.comercio.id).order("creada_en", { ascending: false }).limit(30),
    ultimosCostos(supabase, a.comercio.id),
  ]);
  const itemsDe = new Map<number, Receta["items"]>();
  for (const i of items) itemsDe.set(i.producto_id, [...(itemsDe.get(i.producto_id) ?? []), { insumo: i.insumo_id, cantidad: Number(i.cantidad) }]);
  const fecha = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <Encabezado
        titulo="Recetas"
        detalle="Cargá qué lleva lo que preparás en el local. Al venderlo o elaborarlo, los ingredientes bajan solos del stock y sabés cuánto te cuesta."
      />
      <Recetas
        productos={productos.map((p) => ({
          id: p.id,
          nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
          texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
          precio: p.precio == null ? null : Number(p.precio),
          stock: p.stock == null ? null : Number(p.stock),
          unidad: p.unidad,
          exacto: p.modo === "exacto",
          costo: costos.get(p.id) ?? null,
        }))}
        recetas={recetas.map((x): Receta => ({ producto: x.producto_id, forma: x.forma, rinde: Number(x.rinde), items: itemsDe.get(x.producto_id) ?? [] }))}
        tandas={(tandas ?? []).map((t) => ({
          id: t.id,
          nombre: t.producto_nombre,
          cantidad: Number(t.cantidad),
          unidad: t.unidad,
          costo: t.costo == null ? null : Number(t.costo),
          fecha: fecha(t.creada_en),
          deshecha: !!t.anulada_en,
        }))}
      />
    </>
  );
}
