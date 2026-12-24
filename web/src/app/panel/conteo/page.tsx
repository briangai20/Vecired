import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Conteo } from "@/components/gestion/conteo";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { propuestosHoy } from "@/lib/panel/conteo-diario-datos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";

export const metadata: Metadata = { title: "Contar stock" };

// Conteo de stock: se pasan los códigos con la cámara o el lector y al final
// se aplican las diferencias de una vez.
export default async function PaginaConteo() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "conteo")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: productos }, propuestos] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, precio, stock, unidad, modo, ubicacion").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)),
    propuestosHoy(a.comercio.id),
  ]);
  return (
    <>
      <PartesSeccion acceso={a} actual="conteo" />
      <Encabezado
        titulo="Contar stock"
        detalle="Contá unos pocos productos por día (te decimos cuáles) o todo el local. Pasá los códigos con la cámara o el lector: cada lectura suma uno. Al terminar, ves las diferencias y las aplicás de una vez."
      />
      <Conteo
        comercioId={a.comercio.id}
        propuestos={propuestos}
        balanza={a.balanza}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
          codigo: p.codigo,
          precio: p.precio,
          stock: p.stock,
          unidad: p.unidad,
          exacto: p.modo === "exacto",
          ubicacion: p.ubicacion,
          texto: [p.nombre, p.marca, p.codigo, p.medida, p.color, p.ubicacion].filter(Boolean).join(" "),
        }))}
      />
    </>
  );
}
