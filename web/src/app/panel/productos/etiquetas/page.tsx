import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { Etiquetas } from "./etiquetas";

export const metadata: Metadata = { title: "Etiquetas de precios" };

// Etiquetas para las góndolas: nombre, precio y código de barras, para
// imprimir en una hoja A4 y recortar. Después de subir precios llegan
// elegidos los productos que cambiaron (?de=precios).
export default async function PaginaEtiquetas({ searchParams }: { searchParams: Promise<{ de?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "productos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { de } = await searchParams;
  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: proveedores }] = await Promise.all([
    paginado((d, h) =>
      supabase.from("productos").select("id, nombre, precio, unidad, marca, medida, grupo, codigo, proveedor_id, activo").eq("comercio_id", a.comercio.id).not("precio", "is", null).order("nombre").order("id").range(d, h),
    ),
    supabase.from("proveedores").select("id, nombre").eq("comercio_id", a.comercio.id).order("nombre"),
  ]);

  return (
    <>
      <div className="print:hidden">
        <Encabezado
          titulo="Etiquetas de precios"
          detalle="Elegí los productos, imprimí la hoja y recortá las etiquetas para las góndolas. El código de barras se puede leer con la pistola o la cámara."
          acciones={
            <Link href="/panel/productos" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
              Volver a productos
            </Link>
          }
        />
      </div>
      <Etiquetas
        comercio={{ id: a.comercio.id, nombre: a.comercio.nombre }}
        deSubirPrecios={de === "precios"}
        fecha={hoyAR().fecha}
        proveedores={(proveedores ?? []).map((p) => ({ id: p.id, nombre: p.nombre }))}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: p.nombre,
          precio: Number(p.precio),
          unidad: p.unidad,
          marca: p.marca ?? "",
          medida: p.medida ?? "",
          grupo: p.grupo ?? "",
          codigo: p.codigo,
          proveedor: p.proveedor_id,
          activo: p.activo,
        }))}
      />
    </>
  );
}
