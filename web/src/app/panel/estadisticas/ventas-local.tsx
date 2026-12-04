import Link from "next/link";
import { plata } from "@/lib/formato";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";

const DIA = 86_400_000;
export const LAPSOS = [7, 30, 90] as const;

// Lo que dejan las ventas del local: ganancia (con el último costo de compra
// de cada producto), lo que más se vende y lo que no se mueve.
export async function VentasLocal({ comercio, lapso, enlace }: { comercio: number; lapso: number; enlace: (dias: number) => string }) {
  const supabase = await supabaseServidor();
  const desde = new Date(new Date().getTime() - lapso * DIA).toISOString();
  const [{ data: items }, { data: costos }, { data: productos }, { data: salidas }] = await Promise.all([
    paginado((d, h) => supabase
      .from("venta_items")
      .select("producto_id, nombre, cantidad, precio_unitario, venta:ventas!inner(comercio_id, creada_en, anulada_en)")
      .eq("venta.comercio_id", comercio)
      .gte("venta.creada_en", desde)
      .is("venta.anulada_en", null).order("id").range(d, h)),
    // Último costo de cada producto (las compras más nuevas primero).
    paginado((d, h) => supabase.from("compra_items").select("producto_id, costo_unitario, compra:compras!inner(comercio_id)").eq("compra.comercio_id", comercio).order("id", { ascending: false }).range(d, h), 5000),
    paginado((d, h) => supabase.from("productos").select("id, nombre, stock, modo, activo").eq("comercio_id", comercio).eq("activo", true).order("id").range(d, h)),
    // Lo que salió (ventas del local o reservas): para ver qué no se mueve.
    paginado((d, h) => supabase.from("stock_movimientos").select("producto_id").eq("comercio_id", comercio).in("motivo", ["venta", "reserva"]).gte("creado_en", desde).order("id").range(d, h)),
  ]);

  const costo = new Map<number, number>();
  for (const c of costos ?? []) if (c.producto_id && !costo.has(c.producto_id)) costo.set(c.producto_id, Number(c.costo_unitario));

  // Por producto (los ítems sueltos van por nombre).
  type Fila = { nombre: string; unidades: number; vendido: number; ganancia: number | null };
  const porProducto = new Map<string, Fila>();
  let vendido = 0;
  let conCosto = 0;
  let costoVendido = 0;
  for (const i of items ?? []) {
    const importe = Number(i.precio_unitario) * i.cantidad;
    const cu = i.producto_id ? costo.get(i.producto_id) : undefined;
    vendido += importe;
    if (cu != null && cu > 0) {
      conCosto += importe;
      costoVendido += cu * i.cantidad;
    }
    const clave = i.producto_id ? `p${i.producto_id}` : `n${i.nombre}`;
    const f = porProducto.get(clave) ?? { nombre: i.nombre, unidades: 0, vendido: 0, ganancia: cu != null && cu > 0 ? 0 : null };
    f.unidades += i.cantidad;
    f.vendido += importe;
    if (f.ganancia != null && cu != null) f.ganancia += importe - cu * i.cantidad;
    porProducto.set(clave, f);
  }
  const ganancia = conCosto - costoVendido;
  const unidadesTot = (items ?? []).reduce((t, i) => t + i.cantidad, 0);
  const margen = conCosto ? Math.round((ganancia / conCosto) * 100) : null;
  const sinCosto = vendido - conCosto;
  const top = [...porProducto.values()].sort((a, b) => b.unidades - a.unidades || b.vendido - a.vendido).slice(0, 10);

  const semovieron = new Set((salidas ?? []).map((s) => s.producto_id));
  const quietos = (productos ?? [])
    .filter((p) => !semovieron.has(p.id) && (p.modo !== "exacto" || (p.stock ?? 0) > 0))
    .map((p) => ({ ...p, parado: p.modo === "exacto" && costo.get(p.id) ? (p.stock ?? 0) * costo.get(p.id)! : null }))
    .sort((a, b) => (b.parado ?? 0) - (a.parado ?? 0) || (b.stock ?? 0) - (a.stock ?? 0));
  const plataParada = quietos.reduce((t, p) => t + (p.parado ?? 0), 0);

  return (
    <section className="caja p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold">Ventas del local: lo que te dejan</h2>
          <p className="text-xs text-marino/60">Con el último costo que cargaste en Compras de cada producto.</p>
        </div>
        <div className="flex gap-1.5 text-xs" role="group" aria-label="Período">
          {LAPSOS.map((d) => (
            <Link
              key={d}
              href={enlace(d)}
              scroll={false}
              aria-current={d === lapso ? "true" : undefined}
              className={`rounded-full border px-3 py-1 ${d === lapso ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}
            >
              {d} días
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Vendido" valor={plata(vendido)} detalle={`${unidadesTot} ${unidadesTot === 1 ? "unidad vendida" : "unidades vendidas"}`} />
        <Cifra titulo="Costo de lo vendido" valor={conCosto ? plata(costoVendido) : "—"} detalle={conCosto ? "de los productos con costo" : "Cargá costos en Compras"} />
        <Cifra titulo="Ganancia" valor={conCosto ? plata(ganancia) : "—"} detalle={margen != null ? `${margen}% sobre lo que vendiste` : "Sin costos todavía"} fuerte={conCosto > 0} />
        <Cifra titulo="Plata parada" valor={plataParada ? plata(plataParada) : "—"} detalle={`${quietos.length} ${quietos.length === 1 ? "producto" : "productos"} sin salir en ${lapso} días`} />
      </div>
      {sinCosto > 0 && vendido > 0 ? (
        <p className="mt-2 text-xs text-marino/65">
          {Math.round((sinCosto / vendido) * 100)}% de lo vendido ({plata(sinCosto)}) es de productos sin costo cargado: no entra en la ganancia.{" "}
          <Link href="/panel/compras" className="font-semibold text-[#c2410c] underline">
            Cargar una compra
          </Link>
        </p>
      ) : null}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div>
          <h3 className="text-sm font-bold">Lo que más se vende</h3>
          {top.length ? (
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-marino/60">
                  <th className="pb-1 font-normal">Producto</th>
                  <th className="pb-1 text-right font-normal">Unid.</th>
                  <th className="pb-1 text-right font-normal">Vendido</th>
                  <th className="pb-1 text-right font-normal">Ganancia</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-marino/10">
                {top.map((f, i) => (
                  <tr key={f.nombre + i}>
                    <td className="max-w-0 truncate py-1.5 pr-2">{f.nombre}</td>
                    <td className="py-1.5 text-right font-semibold">{f.unidades}</td>
                    <td className="py-1.5 text-right">{plata(f.vendido)}</td>
                    <td className={`py-1.5 text-right ${f.ganancia == null ? "text-marino/40" : f.ganancia < 0 ? "text-[#c92a2a]" : "text-[#15803d]"}`}>{f.ganancia == null ? "sin costo" : plata(f.ganancia)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-marino/60">No hubo ventas en el local en estos {lapso} días.</p>
          )}
        </div>
        <div>
          <h3 className="text-sm font-bold">Lo que no se mueve</h3>
          <p className="text-xs text-marino/60">Visibles en la web, con stock y sin ventas ni reservas en {lapso} días.</p>
          {quietos.length ? (
            <ul className="mt-2 divide-y divide-marino/10 text-sm">
              {quietos.slice(0, 10).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 truncate">{p.nombre}</span>
                  <span className="shrink-0 text-xs text-marino/60">
                    {p.modo === "exacto" ? `${p.stock} en stock` : "sin cantidad"}
                    {p.parado ? ` · ${plata(p.parado)}` : ""}
                  </span>
                </li>
              ))}
              {quietos.length > 10 ? <li className="py-1.5 text-xs text-marino/60">y {quietos.length - 10} más</li> : null}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-[#15803d]">Todo se movió en estos {lapso} días.</p>
          )}
          {quietos.length ? (
            <p className="mt-2 text-xs text-marino/60">
              Idea:{" "}
              <Link href="/panel/ofertas" className="font-semibold text-[#c2410c] underline">
                ponelos en oferta
              </Link>{" "}
              para que salgan.
            </p>
          ) : null}
        </div>
      </div>
    </section>
  );
}

function Cifra({ titulo, valor, detalle, fuerte }: { titulo: string; valor: string; detalle: string; fuerte?: boolean }) {
  return (
    <div className="rounded-xl border border-marino/10 p-3">
      <p className="text-xs text-marino/65">{titulo}</p>
      <p className={`mt-0.5 text-xl font-black ${fuerte ? "text-[#15803d]" : ""}`}>{valor}</p>
      <p className="text-[11px] text-marino/55">{detalle}</p>
    </div>
  );
}
