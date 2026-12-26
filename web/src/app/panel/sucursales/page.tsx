import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConVoz } from "@/components/con-voz";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { cuantosReponer, reservasRetiradas, resumenVentas, ultimosCostos } from "@/lib/panel/consultas";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { nombreLocal, stockPorLocal, totalesLocales, type NumerosLocal } from "@/lib/panel/sucursales";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { elegirLocal } from "./acciones";
import { EquipoFijo } from "./equipo";
import { MostrarSucursales } from "./mostrar";
import { textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Sucursales" };

// Todos los locales del dueño: los números de cada uno y juntos, el stock de
// un producto en cada local y el botón para abrir otra sucursal.
export default async function PaginaSucursales({ searchParams }: { searchParams: Promise<{ q?: string; nueva?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "sucursales")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { q: qTxt, nueva } = await searchParams;
  const q = (qTxt ?? "").trim().slice(0, 60);

  // Los números se ven de los locales propios (el dueño) o, si es del equipo, del local actual.
  const propios = a.locales.filter((l) => l.propio);
  const locales = propios.length ? propios : a.locales.filter((l) => l.id === a.comercio.id);
  const ids = locales.map((l) => l.id);
  const supabase = await supabaseServidor();
  const hoy = hoyAR().fecha;
  const desdeHoy = new Date(`${hoy}T00:00:00-03:00`).toISOString();
  const desdeMes = new Date(`${hoy.slice(0, 8)}01T00:00:00-03:00`).toISOString();

  const [estados, numeros, buscados] = await Promise.all([
    supabase.from("comercios").select("id, aprobado, motivo_rechazo, mostrar_sucursales").in("id", ids),
    Promise.all(
      locales.map(async (l): Promise<NumerosLocal> => {
        const [dia, mes, retiradas, costos, { data: productos }, { count: reservas }, reponer] = await Promise.all([
          resumenVentas(supabase, l.id, desdeHoy),
          resumenVentas(supabase, l.id, desdeMes),
          reservasRetiradas(supabase, l.id, desdeMes),
          ultimosCostos(supabase, l.id),
          paginado((d, h) => supabase.from("productos").select("id, stock, modo").eq("comercio_id", l.id).eq("activo", true).order("id").range(d, h)),
          supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comercio_id", l.id).eq("estado", "pendiente"),
          // Lo mismo que cuenta "Qué reponer" en el menú.
          cuantosReponer(supabase, l.id),
        ]);
        const deReservas = (desde: string) => retiradas.filter((r) => new Date(r.en) >= new Date(desde)).reduce((t, r) => t + r.vendido, 0);
        const exactos = (productos ?? []).filter((p) => p.modo === "exacto");
        return {
          id: l.id,
          nombre: l.nombre,
          ventasHoy: dia.total + deReservas(desdeHoy),
          ventasMes: mes.total + deReservas(desdeMes),
          mercaderia: exactos.reduce((t, p) => t + Math.max(0, p.stock ?? 0) * (costos.get(p.id) ?? 0), 0),
          bajoMinimo: reponer,
          reservas: reservas ?? 0,
        };
      }),
    ),
    q
      ? supabase
          .from("productos")
          .select("id, comercio_id, nombre, codigo, medida, color, stock, unidad, modo")
          .in("comercio_id", ids)
          .or(`nombre.ilike.%${q.replace(/[%_,()*\\]/g, " ")}%,codigo.eq.${q.replace(/[,()*\\]/g, "")}`)
          .order("nombre")
          .limit(200)
      : Promise.resolve({ data: null }),
  ]);
  const t = totalesLocales(numeros);
  const revision = new Map((estados.data ?? []).map((c) => [c.id, c.aprobado ? null : c.motivo_rechazo ? "Rechazada: revisá los datos" : "En revisión"]));
  // Nada tal cual: puede ser un error de tipeo. Se busca lo parecido entre todos los productos de los locales.
  const hallado =
    q && buscados.data && !buscados.data.length
      ? buscarCorrigiendo(
          (await paginado((d, h) => supabase.from("productos").select("id, comercio_id, nombre, codigo, medida, color, stock, unidad, modo").in("comercio_id", ids).order("id").range(d, h))).data,
          (p) => `${p.nombre} ${p.codigo ?? ""}`,
          q,
        )
      : null;
  const encontrados = buscados.data ? stockPorLocal(hallado?.lista ?? buscados.data, locales) : null;
  const esDueno = a.rol === "dueno";
  const mes = new Date(desdeMes).toLocaleString("es-AR", { month: "long", timeZone: "America/Argentina/Buenos_Aires" });

  return (
    <>
      <Encabezado
        titulo="Sucursales"
        detalle="Tus locales juntos: cuánto vende cada uno, cuánta mercadería tiene y dónde hay stock de cada producto."
        acciones={
          esDueno && !a.fijo ? (
            <Link href="/panel/sucursales/nueva" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
              Abrir una sucursal
            </Link>
          ) : null
        }
      />
      {nueva ? (
        <p role="status" className="mb-4 rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          ✔ Abriste la sucursal <b>{a.comercio.nombre}</b> ({a.comercio.direccion}) y el panel ya trabaja con ella. La publicamos en VeciRed cuando la revisemos; mientras tanto podés cargar el stock, sumar a tu equipo y vender en el mostrador. Para volver a otro local, elegilo arriba en el menú.
        </p>
      ) : null}

      {a.fijo || locales.length > 1 ? <EquipoFijo local={nombreLocal(a.comercio)} fijo={a.fijo} esDueno={esDueno} /> : null}

      {locales.length < 2 && !a.fijo ? (
        <section className="caja mb-4 p-4 sm:p-5">
          <h2 className="font-bold">¿Tenés otro local?</h2>
          <p className="mt-1 text-sm text-(--t-suave)">
            Abrí una sucursal: cada local tiene su dirección en el mapa, su stock, su caja y su equipo, y desde acá ves los números de todos juntos. Podés copiarle tus productos y pedirle o mandarle mercadería de un local al otro.
          </p>
        </section>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Cifra titulo="Ventas de hoy" valor={plata(t.ventasHoy)} detalle={locales.length > 1 ? `de los ${locales.length} locales` : "de este local"} />
        <Cifra titulo={`Ventas de ${mes}`} valor={plata(t.ventasMes)} detalle="mostrador y reservas retiradas, menos devoluciones" />
        <Cifra titulo="Mercadería" valor={t.mercaderia ? plata(t.mercaderia) : "—"} detalle="a costo de compra" />
        <Cifra titulo="Para reponer" valor={String(t.bajoMinimo)} detalle={`${t.bajoMinimo === 1 ? "producto" : "productos"} en "Qué reponer"`} />
      </div>

      <section className="caja mt-4 p-4 sm:p-5">
        <h2 className="text-lg font-black">Cada local</h2>
        <ul className="mt-2 divide-y divide-(--t-borde)">
          {numeros.map((n) => {
            const l = locales.find((x) => x.id === n.id)!;
            const actual = n.id === a.comercio.id;
            return (
              <li key={n.id} className="py-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold break-words">
                      {n.nombre}{" "}
                      {actual ? <span className="rounded-md bg-naranja/15 px-1.5 py-0.5 text-[11px] font-semibold text-[#c2410c]">Estás acá</span> : null}{" "}
                      {revision.get(n.id) ? <span className="rounded-md bg-(--t-capa) px-1.5 py-0.5 text-[11px] font-semibold">{revision.get(n.id)}</span> : null}
                    </p>
                    <p className="text-xs text-(--t-suave)">{l.direccion}</p>
                  </div>
                  {!actual ? (
                    <form action={elegirLocal}>
                      <input type="hidden" name="local" value={n.id} />
                      <input type="hidden" name="volver" value="/panel" />
                      <button className="rounded-xl border border-(--t-borde) px-3 py-1.5 text-xs font-semibold hover:bg-(--t-capa-2)">Trabajar en este local</button>
                    </form>
                  ) : null}
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-5">
                  <Dato t="Hoy" v={plata(n.ventasHoy)} />
                  <Dato t={`En ${mes}`} v={plata(n.ventasMes)} />
                  <Dato t="Mercadería" v={n.mercaderia ? plata(n.mercaderia) : "—"} />
                  <Dato t="Para reponer" v={String(n.bajoMinimo)} />
                  <Dato t="Reservas" v={String(n.reservas)} />
                </dl>
                {locales.length > 1 ? (
                  <div className="mt-2 h-1.5 rounded-full bg-(--t-capa)" title={`${t.parte.get(n.id)} % de la venta del mes`}>
                    <div className="h-1.5 rounded-full bg-naranja" style={{ width: `${t.parte.get(n.id) ?? 0}%` }} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      </section>

      {esDueno && !a.fijo && propios.length > 1 && estados.data ? (
        <MostrarSucursales
          locales={propios.map((l) => {
            const e = estados.data.find((x) => x.id === l.id);
            return { id: l.id, nombre: l.nombre, direccion: l.direccion, mostrar: !!e?.mostrar_sucursales, revision: revision.get(l.id) ?? null, rechazado: !!e?.motivo_rechazo };
          })}
        />
      ) : null}

      {locales.length > 1 ? (
        <section className="caja mt-4 p-4 sm:p-5">
          <h2 className="text-lg font-black">¿En qué local hay?</h2>
          <form className="mt-2 flex gap-2">
            <ConVoz enviar className="min-w-0 flex-1">
              <input name="q" defaultValue={q} placeholder="Nombre o código del producto" aria-label="Producto" className="campo pr-12" />
            </ConVoz>
            <button className="boton shrink-0 rounded-xl px-4 text-sm font-semibold">Buscar</button>
          </form>
          {hallado?.aprox ? <AvisoCorreccion q={q} corregida={hallado.corregida} /> : null}
          {encontrados ? (
            encontrados.length ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-(--t-suave)">
                      <th className="pb-1 font-normal">Producto</th>
                      {locales.map((l) => (
                        <th key={l.id} className="pb-1 pl-3 text-right font-normal">
                          {l.nombre}
                          <span className="block text-[11px]">{l.direccion}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-(--t-borde)">
                    {encontrados.slice(0, 50).map((p) => (
                      <tr key={p.nombre}>
                        <td className="py-1.5 pr-2 break-words">{p.nombre}</td>
                        {p.locales.map((x) => (
                          <td key={x.id} className={`py-1.5 pl-3 text-right ${x.stock === undefined ? "text-(--t-tenue)" : x.stock != null && x.stock <= 0 ? "text-[#b42318]" : "font-semibold"}`}>
                            {x.stock === undefined ? "no lo tiene" : x.stock == null ? "sin contar" : textoCantidad(x.stock, p.unidad)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {usa(a, "pases") ? (
                  <p className="mt-2 text-xs text-(--t-suave)">
                    Para mandar mercadería de un local a otro, usá{" "}
                    <Link href="/panel/pases" className="font-semibold text-[#c2410c] underline">
                      Pases entre locales
                    </Link>
                    .
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="mt-2 text-sm text-(--t-suave)">No hay ningún producto con “{q}” en tus locales.</p>
            )
          ) : null}
        </section>
      ) : null}
    </>
  );
}

function Cifra({ titulo, valor, detalle }: { titulo: string; valor: string; detalle: string }) {
  return (
    <div className="caja p-3">
      <p className="text-xs text-(--t-suave)">{titulo}</p>
      <p className="mt-0.5 text-xl font-black">{valor}</p>
      <p className="text-[11px] text-(--t-tenue)">{detalle}</p>
    </div>
  );
}

function Dato({ t, v }: { t: string; v: string }) {
  return (
    <div>
      <dt className="text-[11px] text-(--t-tenue)">{t}</dt>
      <dd className="font-semibold">{v}</dd>
    </div>
  );
}
