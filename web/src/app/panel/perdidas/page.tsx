import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { hoyAR } from "@/lib/panel/gestion";
import { resumenPerdidas, TIPOS_PERDIDA, valorPerdida, variacion, type Perdida } from "@/lib/panel/perdidas";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { AnotarPerdida } from "./anotar";
import { textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Roturas y pérdidas" };

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

// Lo que se rompe, se pierde, falta, se vence o se usa en el local: anotarlo
// y ver cuánta plata se pierde por mes (a costo de compra).
export default async function PaginaPerdidas() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "perdidas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;

  const [anio, mes] = hoyAR().fecha.split("-").map(Number);
  const inicio = (y: number, m: number) => new Date(`${y}-${String(m).padStart(2, "0")}-01T00:00:00-03:00`).toISOString();
  const esteMes = inicio(anio, mes);
  const mesAnterior = mes === 1 ? inicio(anio - 1, 12) : inicio(anio, mes - 1);

  const supabase = await supabaseServidor();
  const [{ data: productos }, { data: filas }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, stock, unidad, modo, ubicacion").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)),
    paginado((d, h) =>
      supabase
        .from("perdidas")
        .select("id, producto_id, producto_nombre, cantidad, unidad, tipo, costo_unitario, precio_unitario, nota, creada_en")
        .eq("comercio_id", a.comercio.id)
        .gte("creada_en", mesAnterior)
        .order("creada_en", { ascending: false })
        .range(d, h),
    ),
  ]);
  const aPerdida = (f: NonNullable<typeof filas>[number]): Perdida => ({
    producto: f.producto_nombre,
    productoId: f.producto_id,
    cantidad: f.cantidad,
    unidad: f.unidad,
    tipo: f.tipo,
    costo: f.costo_unitario == null ? null : Number(f.costo_unitario),
    precio: f.precio_unitario == null ? null : Number(f.precio_unitario),
  });
  const deEsteMes = (filas ?? []).filter((f) => f.creada_en >= esteMes);
  const r1 = resumenPerdidas(deEsteMes.map(aPerdida));
  const r0 = resumenPerdidas((filas ?? []).filter((f) => f.creada_en < esteMes).map(aPerdida));
  const cambio = variacion(r1.total, r0.total);
  const fecha = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <PartesSeccion acceso={a} actual="perdidas" />
      <Encabezado titulo="Roturas y pérdidas" detalle="Anotá lo que se rompe, se pierde, falta, se vence o se usa en el local, y mirá cuánta plata se pierde por mes." />
      <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
        <AnotarPerdida
          productos={(productos ?? []).map((p) => ({
            id: p.id,
            nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
            codigo: p.codigo,
            stock: p.stock,
            unidad: p.unidad,
            exacto: p.modo === "exacto",
            ubicacion: p.ubicacion,
            texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
          }))}
        />

        <section className="caja p-4 sm:p-5">
          <h2 className="text-lg font-black">En {MESES[mes - 1]}</h2>
          {r1.unidades ? (
            <>
              <p className="mt-2 text-3xl font-black">{plata(r1.total)}</p>
              <p className="text-sm text-(--t-suave)">
                Se perdieron {r1.cuanto}
                {cambio ? ` · ${cambio === "igual" ? "igual que" : `${cambio} frente a`} ${MESES[(mes + 10) % 12]} (${plata(r0.total)})` : ""}
              </p>
              {r1.sinCosto ? (
                <p className="mt-2 rounded-xl bg-(--t-capa) px-3 py-2 text-xs">
                  {r1.sinCosto === 1 ? "1 pérdida no tiene" : `${r1.sinCosto} pérdidas no tienen`} el costo de compra cargado: la contamos a precio de venta. Cargá el costo en Compras para que la cuenta sea exacta.
                </p>
              ) : null}
              <h3 className="mt-4 text-sm font-bold">Por qué</h3>
              <ul className="mt-1 space-y-1.5 text-sm">
                {r1.porTipo.map((t) => (
                  <li key={t.tipo}>
                    <div className="flex justify-between gap-2">
                      <span>
                        <span aria-hidden>{TIPOS_PERDIDA[t.tipo].icono}</span> {TIPOS_PERDIDA[t.tipo].t} <span className="text-(--t-tenue)">· {t.cuanto}</span>
                      </span>
                      <b>{plata(t.valor)}</b>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-(--t-capa)">
                      <div className="h-1.5 rounded-full bg-naranja" style={{ width: `${r1.total ? Math.max(3, (t.valor / r1.total) * 100) : 0}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
              <h3 className="mt-4 text-sm font-bold">Lo que más se pierde</h3>
              <ol className="mt-1 space-y-1 text-sm">
                {r1.masPerdidos.map((p) => (
                  <li key={p.producto} className="flex justify-between gap-2">
                    <span className="min-w-0 break-words">
                      {p.producto} <span className="text-(--t-tenue)">· {p.cuanto}</span>
                    </span>
                    <span className="shrink-0">{plata(p.valor)}</span>
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="mt-2 text-sm text-(--t-suave)">
              Este mes no anotaste pérdidas.{r0.unidades ? ` En ${MESES[(mes + 10) % 12]} fueron ${plata(r0.total)}.` : ""}
            </p>
          )}
        </section>
      </div>

      <section className="caja mt-5 p-4 sm:p-5">
        <h2 className="text-lg font-black">Anotadas este mes</h2>
        {deEsteMes.length ? (
          <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
            {deEsteMes.map((f) => (
              <li key={f.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <b className="break-words">
                    −{textoCantidad(f.cantidad, f.unidad)} {f.producto_nombre}
                  </b>
                  <span className="block text-xs text-(--t-tenue)">
                    {TIPOS_PERDIDA[f.tipo].icono} {TIPOS_PERDIDA[f.tipo].t} · {fecha(f.creada_en)}
                    {f.nota ? ` · ${f.nota}` : ""}
                  </span>
                </span>
                <span className="shrink-0 font-semibold">{plata(valorPerdida(aPerdida(f)))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-(--t-suave)">Todavía nada. Lo que se tira por vencido en “Vencimientos” también aparece acá.</p>
        )}
      </section>
    </>
  );
}
