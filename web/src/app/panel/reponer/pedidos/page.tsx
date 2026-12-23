import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { VerMas } from "@/components/panel/ver-mas";
import { plataExacta } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { nombresProductos } from "@/lib/panel/consultas";
import { compararPedido, cuandoPedido, pedidoVigente } from "@/lib/panel/pedidos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { redondear3, sumarCantidades, textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Historial de pedidos" };

// Lo que se le pidió a cada proveedor desde Qué reponer: cuándo, cuánto se
// estimaba gastar y, si ya llegó, qué vino y qué faltó.
export default async function PaginaPedidos() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "reponer")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: pedidos }, { data: proveedores }] = await Promise.all([
    supabase
      .from("pedidos_proveedor")
      .select("id, proveedor_id, items, creado_en, estado, compra_id, recibido_en, costo_estimado")
      .eq("comercio_id", a.comercio.id)
      .order("creado_en", { ascending: false })
      .limit(80),
    supabase.from("proveedores").select("id, nombre").eq("comercio_id", a.comercio.id),
  ]);
  const ps = pedidos ?? [];
  const compraIds = ps.map((p) => p.compra_id).filter((x): x is number => x != null);
  const { data: compras } = compraIds.length
    ? await supabase.from("compras").select("id, total, total_factura, compra_items(producto_id, nombre, cantidad, unidad)").eq("comercio_id", a.comercio.id).in("id", compraIds)
    : { data: [] };
  const nombres = await nombresProductos(
    supabase,
    a.comercio.id,
    [...new Set(ps.flatMap((p) => Object.keys(p.items).map(Number)))].filter((n) => n > 0),
  );
  const proveedorDe = new Map((proveedores ?? []).map((p) => [p.id, p.nombre]));
  const compraDe = new Map((compras ?? []).map((c) => [c.id, c]));

  return (
    <>
      <Link href="/panel/reponer" className="text-sm font-semibold text-[#c2410c] hover:underline">
        ← Qué reponer
      </Link>
      <Encabezado
        titulo="Historial de pedidos"
        detalle="Todo lo que le pediste a cada proveedor desde Qué reponer. Cuando cargás la compra, el pedido queda como recibido y ves si faltó algo."
      />
      {ps.length ? (
        <VerMas como="div" inicial={20} className="grid items-start gap-3 lg:grid-cols-2">
          {ps.map((p) => {
            const items = Object.entries(p.items).map(([id, n]) => ({ id: Number(id), nombre: "Producto borrado", unidad: "unidad", ...nombres.get(Number(id)), n: Number(n) }));
            const compra = p.compra_id ? compraDe.get(p.compra_id) : undefined;
            const comp = compra ? compararPedido(items, compra.compra_items) : null;
            const llego = new Map<number, number>();
            for (const i of compra?.compra_items ?? []) if (i.producto_id) llego.set(i.producto_id, redondear3((llego.get(i.producto_id) ?? 0) + i.cantidad));
            const sinLlegar = p.estado === "vencido" || (p.estado === "pedido" && !pedidoVigente({ en: p.creado_en, items: p.items }, null));
            return (
              <details key={p.id} className="caja group p-4">
                <summary className="cursor-pointer list-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-bold">{p.proveedor_id ? (proveedorDe.get(p.proveedor_id) ?? "Proveedor borrado") : "Sin proveedor"}</p>
                      <p className="text-xs text-marino/60">
                        Pedido {cuandoPedido(p.creado_en)} · {items.length} {items.length === 1 ? "producto" : "productos"} ({sumarCantidades(items.map((i) => ({ cantidad: i.n, unidad: i.unidad })))})
                        <span className="ml-1 text-[#c2410c] group-open:hidden">· Ver</span>
                      </p>
                    </div>
                    <Estado recibido={p.estado === "recibido"} sinLlegar={sinLlegar} completo={comp?.completo ?? true} />
                  </div>
                  <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
                    <div>
                      <dt className="inline text-marino/60">Estimado: </dt>
                      <dd className="inline font-semibold">{p.costo_estimado != null ? plataExacta(Number(p.costo_estimado)) : "—"}</dd>
                    </div>
                    {compra ? (
                      <div>
                        <dt className="inline text-marino/60">Pagaste: </dt>
                        <dd className="inline font-semibold">{plataExacta(Number(compra.total_factura ?? compra.total))}</dd>
                      </div>
                    ) : null}
                    {p.recibido_en ? (
                      <div>
                        <dt className="inline text-marino/60">Llegó </dt>
                        <dd className="inline font-semibold">{cuandoPedido(p.recibido_en)}</dd>
                      </div>
                    ) : null}
                  </dl>
                </summary>
                <table className="mt-3 w-full text-xs">
                  <thead>
                    <tr className="text-left text-marino/60">
                      <th className="pb-1 font-normal">Producto</th>
                      <th className="pb-1 text-right font-normal">Pedido</th>
                      {compra ? <th className="pb-1 text-right font-normal">Llegó</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-marino/10">
                    {items.map((i) => {
                      const l = llego.get(i.id) ?? 0;
                      return (
                        <tr key={i.id} className={compra && l < i.n ? "text-[#9a3412]" : ""}>
                          <td className="py-1 pr-2">{i.nombre}</td>
                          <td className="py-1 text-right">{textoCantidad(i.n, i.unidad)}</td>
                          {compra ? <td className="py-1 text-right font-semibold">{l < i.n ? `${textoCantidad(l, i.unidad)} (faltan ${textoCantidad(i.n - l, i.unidad)})` : textoCantidad(l, i.unidad)}</td> : null}
                        </tr>
                      );
                    })}
                    {comp?.fuera.map((d) => (
                      <tr key={`f${d.id}`} className="text-marino/60">
                        <td className="py-1 pr-2">{d.nombre} (no estaba en el pedido)</td>
                        <td className="py-1 text-right">—</td>
                        <td className="py-1 text-right font-semibold">{textoCantidad(d.llego, d.unidad)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            );
          })}
        </VerMas>
      ) : (
        <div className="caja p-8 text-center">
          <p className="text-3xl">📋</p>
          <p className="mt-2 font-semibold">Todavía no hay pedidos</p>
          <p className="mt-1 text-sm text-marino/65">Cuando mandes un pedido desde Qué reponer (o toques “Ya lo pedí”), va a quedar acá.</p>
        </div>
      )}
    </>
  );
}

function Estado({ recibido, sinLlegar, completo }: { recibido: boolean; sinLlegar: boolean; completo: boolean }) {
  const [texto, color] = recibido
    ? completo
      ? ["Llegó completo", "bg-[#15803d]/12 text-[#15803d]"]
      : ["Llegó incompleto", "bg-[#c2410c]/12 text-[#c2410c]"]
    : sinLlegar
      ? ["No llegó", "bg-marino/10 text-marino/70"]
      : ["Esperando", "bg-[#b45309]/12 text-[#b45309]"];
  return <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${color}`}>{texto}</span>;
}
