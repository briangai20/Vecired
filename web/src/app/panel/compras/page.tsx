import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { enlaceWhatsapp, hayQueReponer, textoDias } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { borrarProveedor } from "../gestion-acciones";
import { FormProveedor } from "./form-proveedor";
import { NuevaCompra } from "./nueva-compra";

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
    .map(([id, n]) => ({ id, cantidad: Math.round(n) }));
  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: proveedores }, { data: compras }, { data: costos }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, stock, stock_minimo, modo, proveedor_id").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)),
    supabase.from("proveedores").select("id, nombre, contacto, whatsapp, dias, nota").eq("comercio_id", a.comercio.id).order("nombre"),
    supabase
      .from("compras")
      .select("id, total, remito, creada_en, proveedor:proveedores(nombre), compra_items(nombre, cantidad)")
      .eq("comercio_id", a.comercio.id)
      .order("creada_en", { ascending: false })
      .limit(15),
    // Último costo de cada producto (para no escribirlo de nuevo).
    paginado((d, h) => supabase.from("compra_items").select("producto_id, costo_unitario, compra:compras!inner(comercio_id, creada_en)").eq("compra.comercio_id", a.comercio.id).order("id", { ascending: false }).range(d, h), 5000),
  ]);
  const ultimoCosto = new Map<number, number>();
  for (const c of costos ?? []) if (c.producto_id && !ultimoCosto.has(c.producto_id)) ultimoCosto.set(c.producto_id, Number(c.costo_unitario));
  const ps = productos ?? [];
  const provs = proveedores ?? [];
  const fecha = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });

  return (
    <>
      <Encabezado titulo="Compras y proveedores" detalle="Cuando llega el proveedor, cargás lo que trajo y el stock sube solo, también en la web." />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
        <section className="caja p-4 sm:p-5">
          <h2 className="mb-3 text-base font-bold">Nueva compra</h2>
          {ps.length ? (
            <NuevaCompra
              key={pedidoTxt ?? "nueva"}
              inicial={Number(elegido) || null}
              pedido={pedido}
              proveedores={provs.map((p) => ({ id: p.id, nombre: p.nombre }))}
              productos={ps.map((p) => ({
                id: p.id,
                nombre: p.nombre,
                codigo: p.codigo,
                stock: p.stock,
                exacto: p.modo === "exacto",
                proveedor: p.proveedor_id,
                ultimoCosto: ultimoCosto.get(p.id) ?? null,
              }))}
            />
          ) : (
            <p className="text-sm text-marino/65">Primero cargá tus productos en Productos y stock.</p>
          )}
        </section>

        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">Últimas compras</h2>
          {compras?.length ? (
            <ul className="mt-2 divide-y divide-marino/10">
              {compras.map((c) => {
                const unidades = c.compra_items.reduce((t, i) => t + i.cantidad, 0);
                return (
                  <li key={c.id} className="py-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">{c.proveedor?.nombre ?? "Sin proveedor"}</span>
                      <span className="font-bold">{plata(Number(c.total))}</span>
                    </div>
                    <p className="text-xs text-marino/60">
                      {fecha(c.creada_en)} · {unidades} {unidades === 1 ? "unidad" : "unidades"}
                      {c.remito ? ` · remito ${c.remito}` : ""}
                    </p>
                    <p className="line-clamp-1 text-xs text-marino/50">{c.compra_items.map((i) => `${i.cantidad} × ${i.nombre}`).join(", ")}</p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-marino/65">Todavía no cargaste compras.</p>
          )}
        </section>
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
                <div key={pv.id} className="caja p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{pv.nombre}</p>
                      <p className="text-xs text-marino/60">{[pv.contacto, pv.whatsapp].filter(Boolean).join(" · ") || "Sin contacto"}</p>
                    </div>
                    {pv.whatsapp ? (
                      <a href={enlaceWhatsapp(pv.whatsapp, `Hola${pv.contacto ? ` ${pv.contacto}` : ""}, te escribo de ${a.comercio.nombre}.`)} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-lg bg-[#25d366] px-2.5 py-1 text-xs font-semibold text-white">
                        WhatsApp
                      </a>
                    ) : null}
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
                      <dd className={`font-semibold ${pedir ? "text-[#c2410c]" : "text-[#15803d]"}`}>{pedir ? <a href="/panel/reponer">{pedir} productos</a> : "Nada"}</dd>
                    </div>
                  </dl>
                  {pv.nota ? <p className="mt-2 text-xs text-marino/60">{pv.nota}</p> : null}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <FormProveedor proveedor={pv} textoBoton="Editar" />
                    <form action={borrarProveedor}>
                      <input type="hidden" name="id" value={pv.id} />
                      <BotonEnviar enviando="Borrando…" className="rounded-lg px-3 py-1.5 text-xs text-marino/60 hover:bg-marino/5">
                        Borrar
                      </BotonEnviar>
                    </form>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="caja p-6 text-center text-sm text-marino/65">Todavía no cargaste proveedores. Sumalos para armar los pedidos y saber qué día pasa cada uno.</div>
        )}
      </section>
    </>
  );
}
