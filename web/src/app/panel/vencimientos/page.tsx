import type { Metadata } from "next";
import { ColumnaPegajosa } from "@/components/panel/columna-pegajosa";
import { VerMas } from "@/components/panel/ver-mas";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { estadoVencimiento, type GrupoVencimiento } from "@/lib/panel/vencimientos";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { borrarVencimiento, retirarVencimiento } from "../gestion-acciones";
import { NuevoVencimiento } from "./nuevo";
import { sumarCantidades, textoCantidad, unidadDe, UNIDADES, vaSuelto } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Vencimientos" };

const GRUPOS: { id: GrupoVencimiento; titulo: string; color: string }[] = [
  { id: "vencido", titulo: "Ya vencidos: sacalos de la góndola", color: "text-[#c92a2a]" },
  { id: "semana", titulo: "Vencen esta semana", color: "text-[#b45309]" },
  { id: "mes", titulo: "Vencen este mes", color: "text-marino" },
  { id: "despues", titulo: "Más adelante", color: "text-marino/70" },
];

// Las tandas de mercadería que vencen: lo vencido para sacar, lo que vence
// pronto para venderlo antes (una oferta) y lo que viene más adelante.
export default async function PaginaVencimientos() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "vencimientos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const hoy = hoyAR().fecha;
  const supabase = await supabaseServidor();
  const [{ data: pendientes }, { data: productos }] = await Promise.all([
    paginado((d, h) =>
      supabase
        .from("vencimientos")
        .select("id, vence, cantidad, nota, compra_id, producto:productos(id, nombre, stock, unidad, modo)")
        .eq("comercio_id", a.comercio.id)
        .is("retirado_en", null)
        .order("vence")
        .order("id")
        .range(d, h),
    ),
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, unidad").eq("comercio_id", a.comercio.id).eq("activo", true).order("nombre").range(d, h)),
  ]);
  const filas = (pendientes ?? []).filter((v) => v.producto).map((v) => ({ ...v, estado: estadoVencimiento(v.vence, hoy) }));
  const verCompras = estadoSeccion(a, SECCIONES.find((s) => s.id === "compras")!) === "ok";

  return (
    <>
      <Encabezado
        titulo="Vencimientos"
        detalle={`Lo que vence, para sacarlo a tiempo o venderlo antes con una oferta. Te avisamos en el menú desde una semana antes.${verCompras ? " Al cargar una compra podés poner la fecha de cada producto y se anota sola." : ""}`}
        acciones={
          verCompras ? (
            <Link href="/panel/compras" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
              Cargar una compra
            </Link>
          ) : null
        }
      />

      <div className="grid items-start gap-5 xl:grid-cols-[1fr_24rem]">
        <ColumnaPegajosa desde="xl">
          <div className="space-y-5">
            {filas.length ? (
              GRUPOS.map((g) => {
                const items = filas.filter((f) => f.estado.grupo === g.id);
                if (!items.length) return null;
                return (
                  <section key={g.id} className="caja p-4 sm:p-5">
                    <h2 className={`text-base font-bold ${g.color}`}>
                      {g.titulo} <span className="font-normal text-marino/55">({items.length})</span>
                    </h2>
                    <VerMas inicial={10} className="mt-2 divide-y divide-marino/10">
                      {items.map((v) => {
                        const p = v.producto!;
                        const stock = p.modo === "exacto" ? (p.stock ?? 0) : null;
                        const minimo = vaSuelto(p.unidad) ? 0.001 : 1;
                        const tirar = Math.max(minimo, Math.min(v.cantidad ?? stock ?? 1, stock ?? 99999));
                        return (
                          <li key={v.id} className="py-3 text-sm">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <span className="font-semibold">{p.nombre}</span>
                              <span className={`text-xs font-bold ${g.color}`}>{v.estado.texto}</span>
                            </div>
                            <p className="text-xs text-marino/60">
                              {v.vence.slice(8, 10)}/{v.vence.slice(5, 7)}/{v.vence.slice(0, 4)}
                              {v.cantidad ? ` · ${sumarCantidades([{ cantidad: v.cantidad, unidad: p.unidad }])} de esta tanda` : ""}
                              {stock != null ? ` · hay ${textoCantidad(stock, p.unidad)} en stock` : ""}
                              {v.compra_id ? " · de una compra" : ""}
                              {v.nota ? ` · ${v.nota}` : ""}
                            </p>
                            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                              <form action={retirarVencimiento}>
                                <input type="hidden" name="id" value={v.id} />
                                <BotonEnviar enviando="…" className="rounded-lg border border-marino/20 px-2.5 py-1.5 font-semibold hover:bg-marino/5">
                                  Ya no queda
                                </BotonEnviar>
                              </form>
                              {stock ? (
                                <details className="group">
                                  <summary className="cursor-pointer list-none rounded-lg border border-marino/20 px-2.5 py-1.5 font-semibold hover:bg-marino/5">Lo tiré…</summary>
                                  <form action={retirarVencimiento} className="mt-2 flex flex-wrap items-center gap-2">
                                    <input type="hidden" name="id" value={v.id} />
                                    <input type="hidden" name="tirar" value="1" />
                                    <label className="flex items-center gap-1.5">
                                      Bajar del stock
                                      <input name="cantidad" type="number" min={minimo} step={minimo} max={stock} defaultValue={tirar} required className="campo w-20 py-1" />
                                      {vaSuelto(p.unidad) ? UNIDADES[unidadDe(p.unidad)].sufijo : null}
                                    </label>
                                    <BotonEnviar enviando="…" className="rounded-lg bg-[#c92a2a] px-2.5 py-1.5 font-semibold text-white hover:bg-[#a61e1e]">
                                      Confirmar
                                    </BotonEnviar>
                                  </form>
                                </details>
                              ) : null}
                              {g.id === "semana" || g.id === "mes" ? (
                                <Link href={`/panel/ofertas?producto=${p.id}&hasta=${v.vence}`} className="rounded-lg border border-naranja/40 bg-naranja/10 px-2.5 py-1.5 font-semibold hover:bg-naranja/20">
                                  Ponerlo en oferta
                                </Link>
                              ) : null}
                              <form action={borrarVencimiento} className="ml-auto">
                                <input type="hidden" name="id" value={v.id} />
                                <BotonEnviar enviando="…" aria-label={`Borrar el vencimiento de ${p.nombre} (si se cargó mal)`} title="Borrar (si se cargó mal)" className="grid h-7 w-7 place-items-center rounded-lg text-marino/45 hover:bg-marino/5">
                                  ✕
                                </BotonEnviar>
                              </form>
                            </div>
                          </li>
                        );
                      })}
                    </VerMas>
                  </section>
                );
              })
            ) : (
              <section className="caja p-6 text-center text-sm text-marino/70">
                <p className="font-semibold text-marino">No tenés vencimientos anotados.</p>
                <p className="mt-1">Anotá la fecha de lo que vence (lácteos, fiambres, medicamentos, alimento balanceado…) y te avisamos antes.</p>
              </section>
            )}
          </div>
  
        </ColumnaPegajosa>
        <ColumnaPegajosa desde="xl">
          <section className="caja p-4 sm:p-5">
            <h2 className="mb-3 text-base font-bold">Anotar un vencimiento</h2>
            <NuevoVencimiento productos={productos ?? []} hoy={hoy} />
          </section>
        </ColumnaPegajosa>
      </div>
    </>
  );
}
