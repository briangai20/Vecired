import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { reservasRetiradas, resumenVentas, ultimosCostos } from "@/lib/panel/consultas";
import { gananciaPorProducto, MARGEN_BAJO, ORDENES, ordenar, resumenGanancia, type FilaGanancia, type Orden } from "@/lib/panel/ganancia";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { sumarCantidades, textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Ganancia por producto" };

const LAPSOS = ["30", "90", "todo"] as const;
type Lapso = (typeof LAPSOS)[number];
const POR_PAGINA = 50;
const DIA = 86_400_000;

const porcentaje = (n: number | null) => (n == null ? "—" : `${String(n).replace(".", ",")} %`);
const color = (m: number | null) => (m == null ? "text-(--t-tenue)" : m < 0 ? "text-[#b42318]" : m < MARGEN_BAJO ? "text-[#b45309]" : "text-[#15803d]");
const textoDias = (f: FilaGanancia) =>
  f.diasStock == null ? (f.unidades === 0 && (f.stock ?? 0) > 0 ? "no se vendió" : "—") : f.diasStock > 365 ? "más de un año" : `${f.diasStock} días`;

// Cuánto deja cada producto: ganancia, margen, A/B/C y plata en mercadería.
export default async function PaginaGanancia({ searchParams }: { searchParams: Promise<{ lapso?: string; orden?: string; todos?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "ganancia")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;

  const q = await searchParams;
  const lapso = LAPSOS.find((d) => d === q.lapso) ?? "30";
  const orden: Orden = q.orden && q.orden in ORDENES ? (q.orden as Orden) : "ganancia";
  const todos = q.todos === "1";
  const enlace = (x: { lapso?: Lapso; orden?: Orden; todos?: boolean }) =>
    `/panel/ganancia?${new URLSearchParams({ lapso: x.lapso ?? lapso, orden: x.orden ?? orden, ...((x.todos ?? todos) ? { todos: "1" } : {}) })}`;

  const supabase = await supabaseServidor();
  const comercio = a.comercio.id;
  const ahora = new Date().getTime();
  const desde = lapso === "todo" ? "2000-01-01T00:00:00Z" : new Date(ahora - Number(lapso) * DIA).toISOString();
  const [ventas, retiradas, costos, { data: productos }, { data: primera }] = await Promise.all([
    resumenVentas(supabase, comercio, desde),
    reservasRetiradas(supabase, comercio, desde),
    ultimosCostos(supabase, comercio),
    paginado((d, h) => supabase.from("productos").select("id, nombre, medida, color, precio, stock, unidad, modo").eq("comercio_id", comercio).eq("activo", true).order("id").range(d, h)),
    lapso === "todo" ? supabase.from("ventas").select("creada_en").eq("comercio_id", comercio).is("anulada_en", null).order("creada_en").limit(1).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  // "Siempre": los días desde lo primero que se vendió, para saber a qué ritmo sale cada producto.
  const inicio = Math.min(ahora, ...[primera?.creada_en, ...retiradas.map((x) => x.en)].filter((x) => x != null).map((x) => new Date(x).getTime()));
  const dias = lapso === "todo" ? Math.max(1, Math.ceil((ahora - inicio) / DIA)) : Number(lapso);
  const filas = gananciaPorProducto(
    (productos ?? []).map((p) => ({
      id: p.id,
      nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
      precio: p.precio,
      costo: costos.get(p.id) ?? null,
      stock: p.stock,
      unidad: p.unidad,
      exacto: p.modo === "exacto",
    })),
    [...ventas.productos, ...retiradas],
    dias,
  );
  const res = resumenGanancia(filas);
  const lista = ordenar(filas, orden).filter((f) => todos || f.unidades > 0 || (f.stock ?? 0) > 0);
  const visibles = lista.slice(0, POR_PAGINA);
  const sinCosto = (productos ?? []).filter((p) => !costos.get(p.id)).length;

  return (
    <>
      <Encabezado titulo="Ganancia por producto" detalle="Cuánto te deja cada producto, cuáles hacen la mayor parte de la venta y cuánta plata tenés en mercadería." />
      <PartesSeccion acceso={a} actual="ganancia" />

      <div className="mb-4 flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Período">
        {LAPSOS.map((d) => (
          <Link
            key={d}
            href={enlace({ lapso: d })}
            scroll={false}
            aria-current={d === lapso ? "true" : undefined}
            className={`rounded-full border px-3 py-1 ${d === lapso ? "border-marino bg-marino font-semibold text-white" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
          >
            {d === "todo" ? "Siempre" : `Últimos ${d} días`}
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Ganancia" valor={res.margen == null ? "—" : plata(res.ganancia)} detalle={res.margen == null ? "Cargá costos en Compras" : `${porcentaje(res.margen)} sobre lo que tiene costo`} fuerte />
        <Cifra titulo="Vendido" valor={plata(res.vendido)} detalle={res.vendidoSinCosto > 0 ? `${plata(res.vendidoSinCosto)} sin costo cargado` : "todo con costo"} />
        <Cifra
          titulo="Los que más venden (A)"
          valor={res.partA == null ? "—" : `${res.clases.A} ${res.clases.A === 1 ? "producto" : "productos"}`}
          detalle={res.partA == null ? "Sin ventas en el período" : `hacen el ${porcentaje(res.partA)} de la venta`}
        />
        <Cifra titulo="Plata en mercadería" valor={res.enStock ? plata(res.enStock) : "—"} detalle={sinCosto ? `a costo; ${sinCosto} ${sinCosto === 1 ? "producto sin costo" : "productos sin costo"}` : "a costo de compra"} />
      </div>
      {sinCosto ? (
        <p className="mt-2 text-xs text-(--t-suave)">
          Para que las cuentas sean completas, cargá el costo de los productos que faltan en{" "}
          {usa(a, "compras") ? (
            <Link href="/panel/compras" className="font-semibold text-[#c2410c] underline">
              Compras
            </Link>
          ) : (
            <>
              Compras (está apagada:{" "}
              <Link href="/panel/gestion" className="font-semibold text-[#c2410c] underline">
                prendela en Mi gestión
              </Link>
              )
            </>
          )}
          .
        </p>
      ) : null}

      {res.margenBajo.length || res.sobrestock.length ? (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          {res.margenBajo.length ? (
            <section className="caja p-4">
              <h2 className="font-bold">Te dejan poco</h2>
              <p className="text-xs text-(--t-suave)">Con el precio y el costo de hoy ganás menos del {MARGEN_BAJO} %. Revisá el precio.</p>
              <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
                {res.margenBajo.slice(0, 6).map((f) => (
                  <li key={f.clave} className="flex justify-between gap-2 py-1.5">
                    <span className="min-w-0 break-words">{f.nombre}</span>
                    <b className={`shrink-0 ${color(f.margenHoy)}`}>{porcentaje(f.margenHoy)}</b>
                  </li>
                ))}
              </ul>
              {res.margenBajo.length > 6 ? <p className="mt-1 text-xs text-(--t-tenue)">y {res.margenBajo.length - 6} más</p> : null}
            </section>
          ) : null}
          {res.sobrestock.length ? (
            <section className="caja p-4">
              <h2 className="font-bold">Plata quieta</h2>
              <p className="text-xs text-(--t-suave)">Hay stock para más de 3 meses al ritmo de venta. Idea: ponelos en oferta o comprá menos.</p>
              <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
                {res.sobrestock.slice(0, 6).map((f) => (
                  <li key={f.clave} className="flex justify-between gap-2 py-1.5">
                    <span className="min-w-0 break-words">
                      {f.nombre} <span className="text-xs text-(--t-tenue)">· {textoDias(f)}</span>
                    </span>
                    <b className="shrink-0">{plata(f.enStock)}</b>
                  </li>
                ))}
              </ul>
              {res.sobrestock.length > 6 ? <p className="mt-1 text-xs text-(--t-tenue)">y {res.sobrestock.length - 6} más</p> : null}
            </section>
          ) : null}
        </div>
      ) : null}

      <section className="caja mt-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black">Todos los productos</h2>
          <div className="flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Ordenar">
            {(Object.keys(ORDENES) as Orden[]).map((o) => (
              <Link
                key={o}
                href={enlace({ orden: o })}
                scroll={false}
                aria-current={o === orden ? "true" : undefined}
                className={`rounded-full border px-3 py-1 ${o === orden ? "border-marino bg-marino font-semibold text-white" : "border-(--t-borde) hover:bg-(--t-capa-2)"}`}
              >
                {ORDENES[o]}
              </Link>
            ))}
          </div>
        </div>
        <p className="mt-1 text-xs text-(--t-suave)">
          A: los que hacen el 80 % de la venta · B: el 15 % siguiente · C: el resto. {todos ? "" : "Sin los que no se vendieron ni tienen stock. "}
          <Link href={enlace({ todos: !todos })} scroll={false} className="font-semibold underline">
            {todos ? "Ocultar los sin movimiento" : "Ver todos"}
          </Link>
        </p>

        {visibles.length ? (
          <>
            {/* Compu: tabla */}
            <table className="mt-3 hidden w-full text-sm md:table">
              <thead>
                <tr className="text-left text-xs text-(--t-suave)">
                  <th className="pb-1 font-normal">Producto</th>
                  <th className="pb-1 text-center font-normal">Clase</th>
                  <th className="pb-1 text-right font-normal">Unid.</th>
                  <th className="pb-1 text-right font-normal">Vendido</th>
                  <th className="pb-1 text-right font-normal">Ganancia</th>
                  <th className="pb-1 pl-3 text-right font-normal">Margen de lo vendido</th>
                  <th className="pb-1 pl-3 text-right font-normal">Margen hoy</th>
                  <th className="pb-1 text-right font-normal">Alcanza</th>
                  <th className="pb-1 text-right font-normal">En stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-(--t-borde)">
                {visibles.map((f) => (
                  <tr key={f.clave}>
                    <td className="py-1.5 pr-2 break-words">{f.nombre}</td>
                    <td className="py-1.5 text-center">
                      <Clase c={f.clase} />
                    </td>
                    <td className="py-1.5 text-right whitespace-nowrap">{textoCantidad(f.unidades, f.unidad)}</td>
                    <td className="py-1.5 text-right">{plata(f.vendido)}</td>
                    <td className={`py-1.5 text-right font-semibold ${color(f.margen)}`}>{f.ganancia == null ? (f.unidades ? "sin costo" : "—") : plata(f.ganancia)}</td>
                    <td className={`py-1.5 text-right ${color(f.margen)}`}>{porcentaje(f.margen)}</td>
                    <td className={`py-1.5 text-right ${color(f.margenHoy)}`}>{porcentaje(f.margenHoy)}</td>
                    <td className="py-1.5 text-right text-(--t-suave)">{textoDias(f)}</td>
                    <td className="py-1.5 text-right">{f.enStock == null ? "—" : plata(f.enStock)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Celular: tarjetas */}
            <ul className="mt-3 divide-y divide-(--t-borde) text-sm md:hidden">
              {visibles.map((f) => (
                <li key={f.clave} className="py-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="min-w-0 font-semibold break-words">
                      <Clase c={f.clase} /> {f.nombre}
                    </span>
                    <b className={`shrink-0 ${color(f.margen)}`}>{f.ganancia == null ? (f.unidades ? "sin costo" : "—") : plata(f.ganancia)}</b>
                  </div>
                  <p className="mt-0.5 text-xs text-(--t-suave)">
                    {sumarCantidades([{ cantidad: f.unidades, unidad: f.unidad }])} · {plata(f.vendido)}
                    {f.margen != null ? (
                      <>
                        {" "}· margen de lo vendido <span className={color(f.margen)}>{porcentaje(f.margen)}</span>
                      </>
                    ) : null}
                    {f.margenHoy != null ? (
                      <>
                        {" "}· margen hoy <span className={color(f.margenHoy)}>{porcentaje(f.margenHoy)}</span>
                      </>
                    ) : null}
                    {f.diasStock != null ? ` · alcanza ${textoDias(f)}` : f.unidades === 0 && (f.stock ?? 0) > 0 ? " · no se vendió" : ""}
                    {f.enStock != null ? ` · ${plata(f.enStock)} en stock` : ""}
                  </p>
                </li>
              ))}
            </ul>
            {lista.length > visibles.length ? (
              <p className="mt-2 text-xs text-(--t-tenue)">
                Mostramos los primeros {POR_PAGINA} de {lista.length}. Cambiá el orden para ver otros.
              </p>
            ) : null}
          </>
        ) : (
          <p className="mt-3 text-sm text-(--t-suave)">Todavía no hay ventas ni stock para mostrar.</p>
        )}
        <p className="mt-3 text-[11px] text-(--t-tenue)">
          La ganancia usa el último costo que cargaste en Compras. “Margen de lo vendido” es con lo que cobraste en el período; “Margen hoy”, con el precio que tenés cargado ahora. Si son distintos, cambió el precio o cobraste otro. “Alcanza” es para cuántos días hay stock al ritmo de venta del período.
        </p>
      </section>
    </>
  );
}

function Clase({ c }: { c: FilaGanancia["clase"] }) {
  if (c === "-") return <span className="text-(--t-tenue)">–</span>;
  const estilo = c === "A" ? "bg-[#15803d] text-white" : c === "B" ? "bg-[#fde68a] text-[#713f12]" : "bg-(--t-capa) text-(--t-suave)";
  return <span className={`inline-grid h-5 w-5 place-items-center rounded-md text-[11px] font-black ${estilo}`}>{c}</span>;
}

function Cifra({ titulo, valor, detalle, fuerte }: { titulo: string; valor: string; detalle: string; fuerte?: boolean }) {
  return (
    <div className="caja p-3">
      <p className="text-xs text-(--t-suave)">{titulo}</p>
      <p className={`mt-0.5 text-xl font-black ${fuerte && valor !== "—" ? "text-[#15803d]" : ""}`}>{valor}</p>
      <p className="text-[11px] text-(--t-tenue)">{detalle}</p>
    </div>
  );
}
