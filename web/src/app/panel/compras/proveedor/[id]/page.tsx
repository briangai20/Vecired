import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Bloqueado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { pedidosDeCompras } from "@/lib/panel/consultas";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { DetalleCompra } from "../../detalle-compra";
import { FichaProveedor } from "./ficha";

export const metadata: Metadata = { title: "Proveedor" };

// La ficha de un proveedor: sus datos, los productos que trae con su precio de
// compra y las últimas compras con sus facturas. Se mira; para cambiar algo
// hay que tocar "Editar".
export default async function PaginaProveedor({ params }: { params: Promise<{ id: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "compras")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await supabaseServidor();
  const { data: pv } = await supabase.from("proveedores").select("*").eq("comercio_id", a.comercio.id).eq("id", id).maybeSingle();
  if (!pv) notFound();

  const [{ data: productos }, { data: precios }, { data: compras }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, unidad").eq("comercio_id", a.comercio.id).eq("proveedor_id", id).order("nombre").range(d, h)),
    paginado((d, h) => supabase.from("precios_compra").select("producto_id, precio, actualizado_en").eq("comercio_id", a.comercio.id).order("producto_id").range(d, h)),
    supabase
      .from("compras")
      .select("id, total, remito, creada_en, comprobante, numero, fecha, neto, iva, otros_impuestos, descuento, total_factura, pago, vence_pago, nota, compra_items(producto_id, nombre, cantidad, unidad, costo_unitario)")
      .eq("comercio_id", a.comercio.id)
      .eq("proveedor_id", id)
      .order("creada_en", { ascending: false })
      .limit(20),
  ]);
  const precioDe = new Map((precios ?? []).map((p) => [p.producto_id, p]));
  const pedidoDe = await pedidosDeCompras(supabase, a.comercio.id, (compras ?? []).map((c) => c.id));

  return (
    <>
      <Link href="/panel/compras" className="text-sm font-semibold text-[#c2410c] hover:underline">
        ← Compras y proveedores
      </Link>
      <FichaProveedor
        comercio={a.comercio.nombre}
        proveedor={pv}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: p.nombre,
          codigo: p.codigo,
          unidad: p.unidad,
          precio: precioDe.has(p.id) ? Number(precioDe.get(p.id)!.precio) : null,
          actualizado: precioDe.get(p.id)?.actualizado_en ?? null,
        }))}
      />
      <section className="caja mt-5 p-4 sm:p-5">
        <h2 className="text-base font-bold">Compras y facturas de este proveedor</h2>
        {compras?.length ? (
          <div className="mt-1 divide-y divide-marino/10">
            {compras.map((c) => (
              <DetalleCompra
                key={c.id}
                mostrarProveedor={false}
                pedido={pedidoDe.get(c.id)}
                compra={{ ...c, total: Number(c.total), proveedor: pv.nombre, items: c.compra_items.map((i) => ({ ...i, costo_unitario: Number(i.costo_unitario) })) }}
              />
            ))}
          </div>
        ) : (
          <p className="mt-2 text-sm text-marino/65">Todavía no le cargaste compras.</p>
        )}
      </section>
    </>
  );
}
