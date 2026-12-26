import type { Metadata } from "next";
import { yaEmpezo } from "@/lib/ofertas-fechas";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { fechaAR } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { nombrePromo } from "@/lib/promos";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { ListaPrecios } from "./lista";

export const metadata: Metadata = { title: "Lista de precios" };

// La lista de precios armada para WhatsApp: se copia o se manda directo (a
// quien quieras o a un cliente), con las ofertas vigentes y el enlace a la
// página del comercio.
export default async function PaginaListaPrecios() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "productos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const c = a.comercio.id;
  const supabase = await supabaseServidor();
  const verClientes = puede(a, "vender") && estadoSeccion(a, SECCIONES.find((s) => s.id === "clientes")!) === "ok";
  const [{ data: productos }, { data: proveedores }, { data: ofertas }, { data: clientes }] = await Promise.all([
    paginado((d, h) =>
      supabase
        .from("productos")
        .select("id, nombre, precio, unidad, marca, medida, grupo, codigo, proveedor_id, modo, stock, semaforo")
        .eq("comercio_id", c)
        .eq("activo", true)
        .not("precio", "is", null)
        .order("nombre")
        .order("id")
        .range(d, h),
    ),
    supabase.from("proveedores").select("id, nombre").eq("comercio_id", c).order("nombre"),
    supabase
      .from("ofertas")
      .select("producto_id, precio_oferta, promo, lleva, paga, porcentaje, oferta_productos(producto_id)")
      .eq("comercio_id", c)
      .gte("hasta", fechaAR(new Date()))
      .or(yaEmpezo(fechaAR(new Date()))),
    verClientes ? paginado((d, h) => supabase.from("clientes").select("id, nombre, telefono").eq("comercio_id", c).not("telefono", "is", null).order("nombre").range(d, h)) : Promise.resolve({ data: [] }),
  ]);

  // Oferta y promo vigentes de cada producto (si hay varias, el precio más bajo y la primera promo).
  const oferta = new Map<number, number>();
  const promo = new Map<number, string>();
  for (const o of ofertas ?? []) {
    const ids = [o.producto_id, ...(o.oferta_productos ?? []).map((x) => x.producto_id)].filter((x): x is number => x != null);
    for (const id of ids) {
      if (o.precio_oferta != null && (oferta.get(id) ?? Infinity) > Number(o.precio_oferta)) oferta.set(id, Number(o.precio_oferta));
      if (o.promo && !promo.has(id)) promo.set(id, nombrePromo({ promo: o.promo, lleva: o.lleva, paga: o.paga, porcentaje: o.porcentaje }));
    }
  }

  return (
    <>
      <Encabezado
        titulo="Lista de precios"
        detalle="Armá la lista para mandar por WhatsApp a tus clientes o subirla a tu estado. Sale con las ofertas de hoy y el enlace a tu página."
        acciones={
          <Link href="/panel/productos" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
            Volver a productos
          </Link>
        }
      />
      <ListaPrecios
        comercio={a.comercio.nombre}
        enlace={`https://vecired.com.ar/comercio/${c}`}
        fecha={hoyAR().fecha}
        proveedores={(proveedores ?? []).map((p) => ({ id: p.id, nombre: p.nombre }))}
        clientes={(clientes ?? []).map((x) => ({ id: x.id, nombre: x.nombre, telefono: x.telefono ?? "" }))}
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
          sinStock: p.modo === "exacto" ? (p.stock ?? 0) <= 0 : p.semaforo === "no",
          oferta: oferta.get(p.id) ?? null,
          promo: promo.get(p.id) ?? null,
        }))}
      />
    </>
  );
}
