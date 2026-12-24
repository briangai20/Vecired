import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { DIAS_STOCK } from "@/lib/formato";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { diasParaVencer, ordenarRevision } from "@/lib/panel/revisar-stock";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { ListaRevisar } from "./lista";

export const metadata: Metadata = { title: "Revisar stock" };

const DE_A = 20; // de a pocos, para que se revise mirando

// Los productos que están por figurar "Stock sin confirmar" (o que ya figuran):
// se dice si siguen igual o cuánto hay, y el plazo vuelve a empezar.
export default async function PaginaRevisar() {
  await connection();
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "productos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  if (!usa(a, "revision")) return <Bloqueado motivo="apagada" />;
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const hace30 = new Date(ahora.getTime() - 30 * 86_400_000).toISOString();
  const [{ data: productos }, { data: vistas }] = await Promise.all([
    paginado((d, h) =>
      supabase.from("productos").select("id, nombre, medida, color, codigo, modo, stock, semaforo, unidad, ubicacion, actualizado_en").eq("comercio_id", a.comercio.id).eq("activo", true).in("modo", ["exacto", "semaforo"]).order("id").range(d, h),
    ),
    // Las visitas solo las ve quien ve los números; al resto se le ordena por cantidad.
    paginado((d, h) => supabase.from("vistas").select("producto_id").eq("comercio_id", a.comercio.id).not("producto_id", "is", null).gte("creada_en", hace30).order("id").range(d, h)),
  ]);
  const visitas = new Map<number, number>();
  for (const v of vistas) if (v.producto_id) visitas.set(v.producto_id, (visitas.get(v.producto_id) ?? 0) + 1);
  const lista = ordenarRevision(
    productos.flatMap((p) => {
      const dias = diasParaVencer(p, ahora);
      if (dias == null) return [];
      return [
        {
          id: p.id,
          nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
          codigo: p.codigo,
          exacto: p.modo === "exacto",
          stock: p.stock == null ? null : Number(p.stock),
          semaforo: p.semaforo,
          unidad: p.unidad,
          ubicacion: p.ubicacion,
          visitas: visitas.get(p.id) ?? 0,
          dias,
        },
      ];
    }),
  );

  return (
    <>
      <Encabezado
        titulo="Revisar stock"
        detalle={`Hace días que estos productos no cambian. Si no los revisás, tus clientes ven "Stock sin confirmar" (a los ${DIAS_STOCK.exacto} días, o ${DIAS_STOCK.semaforo} si usás hay/poco).`}
        acciones={
          <Link href="/panel/productos" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
            Volver a productos
          </Link>
        }
      />
      <section className="caja p-4 sm:p-6">
        {lista.length ? (
          <>
            <h2 className="text-lg font-black">{lista.length === 1 ? "1 producto para revisar" : `${lista.length} productos para revisar`}</h2>
            <p className="mt-1 text-sm text-(--t-suave)">Fijate en el local antes de confirmar. Primero van los más vistos y los que tienen menos.</p>
            <div className="mt-2">
              <ListaRevisar productos={lista.slice(0, DE_A)} />
            </div>
            {lista.length > DE_A ? <p className="mt-2 text-sm text-(--t-suave)">Te mostramos {DE_A}: a medida que los revisás aparecen los otros {lista.length - DE_A}.</p> : null}
          </>
        ) : (
          <p className="py-6 text-center text-sm font-semibold text-[#15803d]">✔ Está todo al día: no hay productos para revisar.</p>
        )}
      </section>
    </>
  );
}
