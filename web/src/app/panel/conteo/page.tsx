import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Conteo } from "@/components/gestion/conteo";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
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
  const { data: productos } = await paginado((d, h) =>
    supabase.from("productos").select("id, nombre, marca, medida, color, codigo, stock, modo, ubicacion").eq("comercio_id", a.comercio.id).order("nombre").range(d, h),
  );
  return (
    <>
      <Encabezado
        titulo="Contar stock"
        detalle="Pasá los códigos con la cámara o el lector: cada lectura suma uno. Al terminar, ves las diferencias y las aplicás de una vez."
      />
      <Conteo
        comercioId={a.comercio.id}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
          codigo: p.codigo,
          stock: p.stock,
          exacto: p.modo === "exacto",
          ubicacion: p.ubicacion,
          texto: [p.nombre, p.marca, p.codigo, p.medida, p.color, p.ubicacion].filter(Boolean).join(" "),
        }))}
      />
    </>
  );
}
