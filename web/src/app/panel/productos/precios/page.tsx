import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { ultimosCostos } from "@/lib/panel/consultas";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { SubirPrecios } from "./subir-precios";

export const metadata: Metadata = { title: "Subir precios" };

// Cambiar el precio de muchos productos de una vez: todos, los de un
// proveedor, un grupo o una marca, con redondeo y vista previa.
export default async function PaginaPrecios({ searchParams }: { searchParams: Promise<{ proveedor?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(
    a,
    SECCIONES.find((s) => s.id === "productos")!,
  );
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { proveedor } = await searchParams;
  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: proveedores }, costo] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, precio, marca, grupo, proveedor_id, activo").eq("comercio_id", a.comercio.id).order("nombre").order("id").range(d, h)),
    supabase.from("proveedores").select("id, nombre").eq("comercio_id", a.comercio.id).order("nombre"),
    // El último costo de cada producto (de Compras), para avisar si queda por debajo.
    ultimosCostos(supabase, a.comercio.id),
  ]);

  return (
    <>
      <Encabezado
        titulo="Subir precios"
        detalle="Cambiá el precio de muchos productos de una vez: todos, los de un proveedor, un grupo o una marca. Antes de guardar ves cómo queda cada uno."
        acciones={
          <Link href="/panel/productos" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
            Volver a productos
          </Link>
        }
      />
      <SubirPrecios
        comercioId={a.comercio.id}
        key={proveedor ?? ""}
        proveedorInicial={proveedor ?? ""}
        proveedores={(proveedores ?? []).map((p) => ({
          id: p.id,
          nombre: p.nombre,
        }))}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: p.nombre,
          precio: p.precio == null ? null : Number(p.precio),
          marca: p.marca?.trim() ?? "",
          grupo: p.grupo?.trim() ?? "",
          proveedor: p.proveedor_id,
          activo: p.activo,
          costo: costo.get(p.id) ?? null,
        }))}
      />
    </>
  );
}
