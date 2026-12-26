import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ConVoz } from "@/components/con-voz";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { VerMas } from "@/components/panel/ver-mas";
import { fechaAR, plataExacta } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { estadoPresupuesto, fechaHecho, fechaVence, NOMBRE_ESTADO, numeroPresupuesto, type EstadoPresupuesto } from "@/lib/panel/presupuestos";
import { aPresupuesto, COLUMNAS_PRESUPUESTO } from "@/lib/panel/presupuestos-datos";
import { SECCIONES } from "@/lib/panel/secciones";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { buscarCorrigiendo } from "@/lib/busqueda";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Presupuestos" };

const COLOR: Record<EstadoPresupuesto, string> = {
  vigente: "bg-[#15803d]/10 text-[#15803d]",
  vencido: "bg-[#b45309]/10 text-[#b45309]",
  vendido: "bg-marino text-white",
  cancelado: "bg-(--t-capa) text-(--t-suave)",
};

// Los presupuestos hechos (supabase/69). Se arman en el mostrador.
export default async function PaginaPresupuestos({ searchParams }: { searchParams: Promise<{ ver?: string; q?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "presupuestos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { ver, q: qTxt } = await searchParams;
  const q = (qTxt ?? "").trim().slice(0, 60);
  const supabase = await supabaseServidor();
  const { data } = await supabase.from("presupuestos").select(COLUMNAS_PRESUPUESTO).eq("comercio_id", a.comercio.id).order("creado_en", { ascending: false }).limit(500);
  const hoy = fechaAR(new Date());
  const todos = (data ?? []).map(aPresupuesto).map((p) => ({ ...p, estado: estadoPresupuesto(p, hoy) }));
  const deEstado = todos.filter((p) => !ver || p.estado === ver);
  const porNumero = q ? deEstado.filter((p) => String(p.numero) === String(Number(q))) : [];
  const hallado = buscarCorrigiendo(deEstado, (p) => [p.nombre, ...p.items.map((i) => i.nombre)].join(" "), q);
  const lista = [...porNumero, ...hallado.lista.filter((p) => !porNumero.includes(p))];
  const enlace = (v: string) => `/panel/presupuestos${v || q ? `?${new URLSearchParams({ ...(v ? { ver: v } : {}), ...(q ? { q } : {}) })}` : ""}`;
  return (
    <>
      <Encabezado
        titulo="Presupuestos"
        detalle="Con el logo y los datos de tu comercio, para mandar por WhatsApp, imprimir o guardar en PDF. Cuando el cliente acepta, lo cobrás en el mostrador con esos precios."
        acciones={
          <Link href="/panel/mostrador?presupuesto=nuevo" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
            + Hacer un presupuesto
          </Link>
        }
      />
      {todos.length ? (
        <section className="caja p-4 sm:p-5">
          <form action="/panel/presupuestos" className="flex gap-2">
            {ver ? <input type="hidden" name="ver" value={ver} /> : null}
            <ConVoz enviar className="min-w-0 flex-1">
              <input name="q" defaultValue={q} placeholder="Cliente, producto o número" aria-label="Buscar" className="campo pr-12" />
            </ConVoz>
            <button className="boton shrink-0 rounded-xl px-4 text-sm font-semibold">Buscar</button>
          </form>
          <div className="mt-3 flex flex-wrap gap-1.5 text-xs" role="group" aria-label="Cuáles ver">
            {(["", "vigente", "vencido", "vendido", "cancelado"] as const).map((v) => (
              <Link key={v} href={enlace(v)} className={`rounded-full border px-3 py-1.5 ${(ver ?? "") === v ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}>
                {v ? `${NOMBRE_ESTADO[v]}s` : "Todos"} ({v ? todos.filter((p) => p.estado === v).length : todos.length})
              </Link>
            ))}
          </div>
          {hallado.aprox ? <AvisoCorreccion q={q} corregida={hallado.corregida} className="mt-3" /> : null}
          {lista.length ? (
            <VerMas key={`${ver}-${q}`} inicial={20} paso={30} className="mt-2 divide-y divide-(--t-borde)">
              {lista.map((p) => (
                <li key={p.id}>
                  <Link href={`/panel/presupuestos/${p.numero}`} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 rounded-lg px-1 py-3 text-sm hover:bg-marino/5">
                    <span className="min-w-0 flex-1 basis-52">
                      <span className="block font-semibold break-words">
                        N.º {numeroPresupuesto(p.numero)} · {p.nombre ?? "Sin nombre"}
                      </span>
                      <span className="line-clamp-1 text-xs text-(--t-suave)">{p.items.map((i) => i.nombre).join(", ")}</span>
                      <span className="block text-xs text-(--t-tenue)">
                        {fechaHecho(p.fecha)} · {p.estado === "vendido" ? `venta N.º ${numeroPresupuesto(p.venta!)}` : `vale hasta el ${fechaVence(p.vence)}`}
                      </span>
                    </span>
                    <span className="text-right">
                      <span className="block font-black">{plataExacta(p.total)}</span>
                      <span className={`mt-0.5 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${COLOR[p.estado]}`}>{NOMBRE_ESTADO[p.estado]}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </VerMas>
          ) : (
            <p className="mt-4 text-sm text-(--t-suave)">No hay presupuestos así.</p>
          )}
        </section>
      ) : (
        <section className="caja p-6 text-center text-sm text-(--t-suave)">
          Todavía no hiciste ninguno. En el mostrador, sumá los productos y tocá <b>Hacer un presupuesto</b>.
        </section>
      )}
    </>
  );
}
