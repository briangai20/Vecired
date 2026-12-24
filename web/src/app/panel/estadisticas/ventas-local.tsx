import type { Periodo } from "@/app/(sitio)/comerciante/estadisticas/contenido";
import Link from "next/link";
import { plata } from "@/lib/formato";
import { masVendidos, resumenVentas, ultimosCostos } from "@/lib/panel/consultas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { sumarCantidades, textoCantidad } from "@/lib/panel/peso";

const DIA = 86_400_000;
// Los mismos períodos que el resto de Estadísticas: se elige uno para toda la pantalla.
const BOTONES: [Periodo, string][] = [
  ["7", "7 días"],
  ["30", "30 días"],
  ["90", "90 días"],
  ["365", "1 año"],
  ["todo", "Desde siempre"],
];

// Lo que dejan las ventas del local: ganancia (con el último costo de compra
// de cada producto), lo que más se vende y lo que no se mueve.
export async function VentasLocal({ comercio, conCompras, periodo }: { comercio: number; conCompras: boolean; periodo: Periodo }) {
  const supabase = await supabaseServidor();
  const desde = periodo === "todo" ? "2000-01-01T00:00:00Z" : new Date(new Date().getTime() - Number(periodo) * DIA).toISOString();
  const enLapso = periodo === "todo" ? "desde que empezaste" : `en ${periodo} días`;
  const [ventas, costo, { data: productos }, { data: salidas }] = await Promise.all([
    // Lo vendido por producto y el último costo de cada uno: lo suma la base.
    resumenVentas(supabase, comercio, desde),
    ultimosCostos(supabase, comercio),
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, stock, unidad, modo, activo").eq("comercio_id", comercio).eq("activo", true).order("id").range(d, h)),
    // Lo que salió (ventas del local o reservas): para ver qué no se mueve.
    paginado((d, h) => supabase.from("stock_movimientos").select("producto_id").eq("comercio_id", comercio).in("motivo", ["venta", "reserva"]).gte("creado_en", desde).order("id", { ascending: false }).range(d, h)),
  ]);

  // Por producto (los ítems sueltos van por nombre), con su ganancia si tiene costo.
  let vendido = 0;
  let conCosto = 0;
  let costoVendido = 0;
  // Lo que va por peso se suma aparte: "12 unidades y 3,4 kg".
  const todo: { cantidad: number; unidad?: string }[] = [];
  const sinSuCosto: typeof todo = [];
  // Si hay varios productos con el mismo nombre, se muestra el código para distinguirlos.
  const repetidos = new Set<string>();
  const vistos = new Set<string>();
  for (const p of productos ?? []) {
    const n = p.nombre.trim().toLowerCase();
    if (vistos.has(n)) repetidos.add(n);
    vistos.add(n);
  }
  const porId = new Map((productos ?? []).map((p) => [p.id, p]));
  const conCodigo = (nombre: string, id: number | null) => {
    const codigo = id != null ? porId.get(id)?.codigo : null;
    return codigo && repetidos.has(nombre.trim().toLowerCase()) ? `${nombre} (${codigo})` : nombre;
  };
  const filas: { nombre: string; unidades: number; unidad?: string; vendido: number; ganancia: number | null }[] = [];
  for (const p of ventas.productos) {
    const cu = p.productoId ? costo.get(p.productoId) : undefined;
    const tieneCosto = cu != null && cu > 0;
    vendido += p.vendido;
    const unidad = p.productoId ? porId.get(p.productoId)?.unidad : undefined;
    todo.push({ cantidad: p.unidades, unidad });
    if (!tieneCosto) sinSuCosto.push({ cantidad: p.unidades, unidad });
    if (tieneCosto) {
      conCosto += p.vendido;
      costoVendido += cu * p.unidades;
    }
    filas.push({ nombre: conCodigo(p.nombre, p.productoId), unidades: p.unidades, unidad, vendido: p.vendido, ganancia: tieneCosto ? p.vendido - cu * p.unidades : null });
  }
  const ganancia = conCosto - costoVendido;
  const margen = conCosto ? Math.round((ganancia / conCosto) * 100) : null;
  const sinCosto = vendido - conCosto;
  // La ganancia es solo de lo que tiene costo: si es una parte, se dice de cuánto.
  const parcial = conCosto > 0 && sinCosto > 0;
  const top = masVendidos(filas, 10);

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
        <div className="flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Período">
          {BOTONES.map(([d, texto]) => (
            <Link
              key={d}
              href={`/panel/estadisticas?periodo=${d}`}
              scroll={false}
              aria-current={d === periodo ? "true" : undefined}
              className={`rounded-full border px-3 py-1 ${d === periodo ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}
            >
              {texto}
            </Link>
          ))}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Vendido" valor={plata(vendido)} detalle={sumarCantidades(todo)} />
        <Cifra
          titulo={parcial ? "Costo (solo lo que tiene costo)" : "Costo de lo vendido"}
          valor={conCosto ? plata(costoVendido) : "—"}
          detalle={
            !conCosto
              ? "Cargá costos en Compras"
              : parcial
                ? `de lo que vendiste a ${plata(conCosto)}`
                : "de todo lo vendido"
          }
        />
        <Cifra
          titulo={parcial ? "Ganancia (solo lo que tiene costo)" : "Ganancia"}
          valor={conCosto ? plata(ganancia) : "—"}
          detalle={margen == null ? "Sin costos todavía" : parcial ? `${margen}% sobre esos ${plata(conCosto)}` : `${margen}% sobre lo que vendiste`}
          fuerte={conCosto > 0}
        />
        <Cifra
          titulo="Plata parada"
          valor={plataParada ? plata(plataParada) : "—"}
          detalle={`${quietos.length} ${quietos.length === 1 ? "producto" : "productos"} sin salir ${enLapso}${quietos.length && !plataParada ? ": falta su costo para calcularla" : ""}`}
        />
      </div>
      {sinCosto > 0 && vendido > 0 ? (
        <p className="mt-2 text-xs text-marino/65">
          {conCosto
            ? `La ganancia no es de todo lo vendido: ${sumarCantidades(sinSuCosto)} (${plata(sinCosto)}, el ${Math.round((sinCosto / vendido) * 100)}%) son de productos sin costo cargado, y no sabemos cuánto te dejaron.`
            : `Ningún producto vendido tiene costo cargado, así que no podemos calcular la ganancia.`}{" "}
          {conCompras ? (
            <Link href="/panel/compras" className="font-semibold text-[#c2410c] underline">
              Cargar una compra
            </Link>
          ) : null}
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
                    <td className="py-1.5 pr-2 break-words">{f.nombre}</td>
                    <td className="py-1.5 text-right font-semibold whitespace-nowrap">{textoCantidad(f.unidades, f.unidad)}</td>
                    <td className="py-1.5 text-right">{plata(f.vendido)}</td>
                    <td className={`py-1.5 text-right ${f.ganancia == null ? "text-marino/40" : f.ganancia < 0 ? "text-[#c92a2a]" : "text-[#15803d]"}`}>{f.ganancia == null ? "sin costo" : plata(f.ganancia)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="mt-2 text-sm text-marino/60">No hubo ventas en el local {enLapso}.</p>
          )}
        </div>
        <div>
          <h3 className="text-sm font-bold">Lo que no se mueve</h3>
          <p className="text-xs text-marino/60">Visibles en la web, con stock y sin ventas ni reservas {enLapso}.</p>
          {quietos.length ? (
            <ul className="mt-2 divide-y divide-marino/10 text-sm">
              {quietos.slice(0, 10).map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-2 py-1.5">
                  <span className="min-w-0 break-words">{conCodigo(p.nombre, p.id)}</span>
                  <span className="shrink-0 text-xs text-marino/60">
                    {p.modo === "exacto" ? `${textoCantidad(p.stock ?? 0, p.unidad)} en stock` : "sin cantidad"}
                    {p.parado ? ` · ${plata(p.parado)}` : ""}
                  </span>
                </li>
              ))}
              {quietos.length > 10 ? <li className="py-1.5 text-xs text-marino/60">y {quietos.length - 10} más</li> : null}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-[#15803d]">Todo se movió {enLapso}.</p>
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
