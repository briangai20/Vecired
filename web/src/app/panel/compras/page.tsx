import type { Metadata } from "next";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";
import { VerMas } from "@/components/panel/ver-mas";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { pedidosDeCompras, ultimosCostos } from "@/lib/panel/consultas";
import { hayQueReponer, textoDias } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { DetalleCompra } from "./detalle-compra";
import { FormProveedor } from "./form-proveedor";
import { NuevaCompra } from "./nueva-compra";
import { PreciosCompra } from "./precios-compra";
import { TraerProveedores } from "./traer-proveedores";
import { redondear3 } from "@/lib/panel/peso";
import { nombreLocal } from "@/lib/panel/sucursales";

export const metadata: Metadata = { title: "Compras y proveedores" };

// Cargar lo que trae el proveedor (el stock sube solo) y la lista de proveedores.
export default async function PaginaCompras({ searchParams }: { searchParams: Promise<{ proveedor?: string; pedido?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "compras")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { proveedor: elegido, pedido: pedidoTxt } = await searchParams;
  // Lo que se pidió desde "Qué reponer" (id x cantidad), para cargarlo de una.
  const pedido = (pedidoTxt ?? "")
    .split(",")
    .map((x) => x.split("x").map(Number))
    .filter(([id, n]) => id > 0 && n > 0 && n < 100000)
    .slice(0, 200)
    .map(([id, n]) => ({ id, cantidad: redondear3(n) }));
  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: proveedores }, { data: compras }, ultimoCosto, { data: precios }, { data: otras }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, stock, stock_minimo, unidad, modo, proveedor_id").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)),
    supabase.from("proveedores").select("id, nombre, contacto, whatsapp, dias, nota").eq("comercio_id", a.comercio.id).order("nombre"),
    supabase
      .from("compras")
      .select(
        "id, total, remito, creada_en, comprobante, numero, fecha, neto, iva, otros_impuestos, descuento, total_factura, pago, vence_pago, nota, proveedor:proveedores(nombre), compra_items(producto_id, nombre, cantidad, unidad, costo_unitario)",
      )
      .eq("comercio_id", a.comercio.id)
      .order("creada_en", { ascending: false })
      .limit(15),
    // Último costo de cada producto (para no escribirlo de nuevo).
    ultimosCostos(supabase, a.comercio.id),
    // La lista de precios de compra (con cuándo se actualizó cada uno).
    paginado((d, h) => supabase.from("precios_compra").select("producto_id, precio, actualizado_en").eq("comercio_id", a.comercio.id).order("producto_id").range(d, h)),
    // Las otras sucursales del dueño (para traer sus proveedores).
    a.rol === "dueno" ? supabase.rpc("otras_sucursales", { p_local: a.comercio.id }) : { data: [] },
  ]);
  const precioDe = new Map((precios ?? []).map((p) => [p.producto_id, p]));
  // El pedido con el que llegó cada compra, para ver si faltó algo.
  const pedidoDe = await pedidosDeCompras(supabase, a.comercio.id, (compras ?? []).map((c) => c.id));
  const ps = productos ?? [];
  const provs = proveedores ?? [];

  return (
    <>
      <Encabezado titulo="Compras y proveedores" detalle="Cuando llega el proveedor, cargás lo que trajo y el stock sube solo, también en la web." />
      <PartesSeccion acceso={a} actual="compras" />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
        <ColumnaPegajosa desde="xl">
          <section className="caja p-4 sm:p-5">
            <h2 className="mb-3 text-base font-bold">Nueva compra</h2>
            {ps.length ? (
              <NuevaCompra
                key={pedidoTxt ?? "nueva"}
                inicial={Number(elegido) || null}
                pedido={pedido}
                conVencimiento={usa(a, "vencimientos")}
                proveedores={provs.map((p) => ({ id: p.id, nombre: p.nombre }))}
                productos={ps.map((p) => ({
                  id: p.id,
                  nombre: p.nombre,
                  codigo: p.codigo,
                  stock: p.stock,
                  unidad: p.unidad,
                  exacto: p.modo === "exacto",
                  proveedor: p.proveedor_id,
                  ultimoCosto: ultimoCosto.get(p.id) ?? null,
                }))}
              />
            ) : (
              <p className="text-sm text-marino/65">Primero cargá tus productos en Productos y stock.</p>
            )}
          </section>
  
        </ColumnaPegajosa>
        <ColumnaPegajosa desde="xl">
          <section className="caja p-4 sm:p-5">
            <h2 className="text-base font-bold">Últimas compras</h2>
            {compras?.length ? (
              <VerMas como="div" inicial={8} className="mt-1 divide-y divide-marino/10">
                {compras.map((c) => (
                  <DetalleCompra
                    key={c.id}
                    pedido={pedidoDe.get(c.id)}
                    compra={{ ...c, total: Number(c.total), proveedor: c.proveedor?.nombre ?? null, items: c.compra_items.map((i) => ({ ...i, costo_unitario: Number(i.costo_unitario) })) }}
                  />
                ))}
              </VerMas>
            ) : (
              <p className="mt-2 text-sm text-marino/65">Todavía no cargaste compras.</p>
            )}
          </section>
        </ColumnaPegajosa>
      </div>

      <section className="mt-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-black">Proveedores</h2>
            <p className="text-sm text-marino/65">Quién te trae cada cosa y cuándo pasa.</p>
          </div>
          <FormProveedor textoBoton="+ Agregar proveedor" />
        </div>
        {provs.length ? (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {provs.map((pv) => {
              const suyos = ps.filter((p) => p.proveedor_id === pv.id);
              const pedir = suyos.filter(hayQueReponer).length;
              return (
                <Link key={pv.id} href={`/panel/compras/proveedor/${pv.id}`} className="caja block p-4 transition hover:ring-2 hover:ring-naranja/40">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{pv.nombre}</p>
                      <p className="text-xs text-marino/60">{[pv.contacto, pv.whatsapp].filter(Boolean).join(" · ") || "Sin contacto"}</p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-[#c2410c]">Ver →</span>
                  </div>
                  <dl className="mt-3 space-y-1 text-sm">
                    <div className="flex justify-between gap-2">
                      <dt className="text-marino/65">Pasa</dt>
                      <dd className="font-semibold">{pv.dias.length ? textoDias(pv.dias) : "—"}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-marino/65">Productos que trae</dt>
                      <dd className="font-semibold">{suyos.length}</dd>
                    </div>
                    <div className="flex justify-between gap-2">
                      <dt className="text-marino/65">Para pedirle</dt>
                      <dd className={`font-semibold ${pedir ? "text-[#c2410c]" : "text-[#15803d]"}`}>{pedir ? `${pedir} productos` : "Nada"}</dd>
                    </div>
                  </dl>
                  {pv.nota ? <p className="mt-2 text-xs text-marino/60">{pv.nota}</p> : null}
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="caja p-6 text-center text-sm text-marino/65">Todavía no cargaste proveedores. Sumalos para armar los pedidos y saber qué día pasa cada uno.</div>
        )}
        {a.rol === "dueno" && otras?.length ? <TraerProveedores otras={otras.map((o) => ({ id: o.id, nombre: nombreLocal(o) }))} /> : null}
      </section>

      <section className="caja mt-6 p-4 sm:p-5">
        <h2 className="text-lg font-black">Precios de compra</h2>
        <p className="mb-3 text-sm text-marino/65">Lo que le pagás al proveedor por cada producto. Cuando cargás una compra, el precio aparece puesto solo.</p>
        <PreciosCompra
          proveedores={provs.map((p) => ({ id: p.id, nombre: p.nombre }))}
          productos={ps.map((p) => ({
            id: p.id,
            nombre: p.nombre,
            codigo: p.codigo,
            unidad: p.unidad,
            proveedor: p.proveedor_id,
            precio: precioDe.has(p.id) ? Number(precioDe.get(p.id)!.precio) : null,
            actualizado: precioDe.get(p.id)?.actualizado_en ?? null,
          }))}
        />
      </section>
    </>
  );
}
