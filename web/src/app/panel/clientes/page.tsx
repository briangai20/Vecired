import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Dato, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { enlaceWhatsapp, nombreMedio } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { borrarCliente } from "../gestion-acciones";
import { FormCliente, FormCobro } from "./formularios";

export const metadata: Metadata = { title: "Clientes y fiado" };

// Clientes del comercio y su cuenta corriente: lo que se llevan fiado desde el
// mostrador y lo que van pagando.
export default async function PaginaClientes({ searchParams }: { searchParams: Promise<{ cliente?: string; q?: string; ver?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "clientes")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { cliente: elegidoTxt, q = "", ver } = await searchParams;
  const elegidoId = Number(elegidoTxt) || null;
  const supabase = await supabaseServidor();
  const [{ data: clientes }, { data: saldos }, { data: movs }] = await Promise.all([
    supabase.from("clientes").select("id, nombre, telefono, documento, limite, nota").eq("comercio_id", a.comercio.id).order("nombre").limit(3000),
    supabase.from("saldos_clientes").select("cliente_id, saldo, ultimo_movimiento").eq("comercio_id", a.comercio.id),
    elegidoId
      ? supabase.from("cuenta_movimientos").select("id, tipo, monto, medio_pago, nota, creado_en").eq("cliente_id", elegidoId).order("creado_en", { ascending: true }).limit(500)
      : Promise.resolve({ data: [] }),
  ]);
  const saldo = new Map((saldos ?? []).map((s) => [s.cliente_id, Number(s.saldo)]));
  const todos = (clientes ?? []).map((c) => ({ ...c, limite: c.limite == null ? null : Number(c.limite), saldo: saldo.get(c.id) ?? 0 }));
  const deben = todos.filter((c) => c.saldo > 0);
  const totalDeuda = deben.reduce((t, c) => t + c.saldo, 0);
  const buscado = q.trim().toLowerCase();
  const lista = todos
    .filter((c) => (ver !== "deben" || c.saldo > 0) && (!buscado || c.nombre.toLowerCase().includes(buscado) || (c.telefono ?? "").includes(buscado)))
    .sort((x, y) => (ver === "deben" ? y.saldo - x.saldo : 0));
  const elegido = todos.find((c) => c.id === elegidoId) ?? null;

  // Movimientos con el saldo que fue quedando.
  const cuenta: { id: number; tipo: string; monto: number; medio_pago: string | null; nota: string | null; creado_en: string; saldo: number }[] = [];
  for (const m of movs ?? []) cuenta.push({ ...m, monto: Number(m.monto), saldo: (cuenta.at(-1)?.saldo ?? 0) + Number(m.monto) });
  const fecha = (f: string) => new Date(f).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "short" });
  const enlace = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const todo = { q: q || undefined, ver, ...extra };
    for (const [k, v] of Object.entries(todo)) if (v != null && v !== "") p.set(k, String(v));
    const s = p.toString();
    return `/panel/clientes${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <Encabezado
        titulo="Clientes y fiado"
        detalle="Anotá lo que te deben y cobralo de a poco. Para fiar, en el mostrador elegí “Fiado” y el cliente."
        acciones={<FormCliente textoBoton="+ Cliente nuevo" />}
      />

      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <Dato titulo="Te deben en total" valor={plata(totalDeuda)} detalle={`${deben.length} ${deben.length === 1 ? "cliente" : "clientes"} con deuda`} alerta={totalDeuda > 0} />
        <Dato titulo="Clientes" valor={String(todos.length)} detalle="cargados" />
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1fr_26rem]">
        <section className={`caja p-4 sm:p-5 ${elegido ? "order-2 xl:order-1" : ""}`}>
          <form className="flex flex-wrap items-center gap-2" action="/panel/clientes">
            <input name="q" type="search" defaultValue={q} placeholder="Buscá por nombre o teléfono" aria-label="Buscar cliente" className="campo min-w-0 flex-1 py-2" />
            {ver ? <input type="hidden" name="ver" value={ver} /> : null}
            <button className="rounded-xl border border-marino/20 px-3 py-2 text-sm font-semibold hover:bg-marino/5">Buscar</button>
          </form>
          <div className="mt-2 flex gap-1.5 text-xs">
            {[
              [undefined, "Todos"],
              ["deben", "Con deuda"],
            ].map(([v, t]) => (
              <Link
                key={t}
                href={enlace({ ver: v, cliente: undefined })}
                className={`rounded-full border px-3 py-1 ${ver === v ? "border-marino bg-marino font-semibold text-white" : "border-marino/15 hover:bg-marino/5"}`}
              >
                {t}
              </Link>
            ))}
          </div>
          {lista.length ? (
            <ul className="mt-3 divide-y divide-marino/10">
              {lista.map((c) => (
                <li key={c.id}>
                  <Link href={enlace({ cliente: c.id })} scroll={false} className={`-mx-2 flex items-center gap-3 rounded-xl px-2 py-2.5 hover:bg-marino/5 ${c.id === elegidoId ? "bg-naranja/10" : ""}`}>
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-marino/10 text-sm font-black">{c.nombre.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{c.nombre}</span>
                      <span className="block text-xs text-marino/60">
                        {c.telefono ?? "sin teléfono"}
                        {c.limite ? ` · límite ${plata(c.limite)}` : ""}
                      </span>
                    </span>
                    {c.saldo > 0 ? (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${c.limite && c.saldo > c.limite ? "bg-[#c92a2a]/12 text-[#c92a2a]" : "bg-[#c2410c]/10 text-[#c2410c]"}`}>
                        Debe {plata(c.saldo)}
                      </span>
                    ) : c.saldo < 0 ? (
                      <span className="shrink-0 rounded-full bg-[#15803d]/10 px-2 py-0.5 text-xs font-bold text-[#15803d]">A favor {plata(-c.saldo)}</span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-marino/5 px-2 py-0.5 text-xs text-marino/60">Al día</span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-sm text-marino/65">{todos.length ? "No hay clientes con esa búsqueda." : "Todavía no hay clientes. Sumalos con “Cliente nuevo” o desde el mostrador, al fiar."}</p>
          )}
        </section>

        {elegido ? (
          <section className="caja order-1 space-y-3 p-4 sm:p-5 xl:sticky xl:top-4 xl:order-2">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-black">{elegido.nombre}</h2>
                <p className="text-xs text-marino/60">{[elegido.telefono, elegido.documento, elegido.nota].filter(Boolean).join(" · ") || "Sin datos de contacto"}</p>
              </div>
              <Link href={enlace({ cliente: undefined })} aria-label="Cerrar" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg hover:bg-marino/5">
                ✕
              </Link>
            </div>
            <div className={`rounded-xl p-3 ${elegido.saldo > 0 ? "bg-[#c2410c]/10" : "bg-[#15803d]/10"}`}>
              <p className="text-xs text-marino/70">{elegido.saldo > 0 ? "Debe" : elegido.saldo < 0 ? "Tiene a favor" : "Saldo"}</p>
              <p className="text-2xl font-black">{plata(Math.abs(elegido.saldo))}</p>
              <p className="text-xs text-marino/60">{elegido.limite ? `Límite de fiado ${plata(elegido.limite)}` : "Sin límite de fiado"}</p>
            </div>

            <FormCobro key={`cobro-${elegido.id}`} cliente={elegido.id} saldo={elegido.saldo} />

            <div>
              <p className="text-sm font-bold">Movimientos</p>
              {cuenta.length ? (
                <ul className="mt-1 max-h-72 divide-y divide-marino/10 overflow-y-auto">
                  {[...cuenta].reverse().map((m) => (
                    <li key={m.id} className="flex items-center gap-2 py-1.5 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {m.tipo === "pago" ? `Pagó en ${nombreMedio(m.medio_pago ?? "efectivo").toLowerCase()}` : m.tipo === "anulacion" ? "Venta anulada" : "Fiado"}
                          {m.nota ? ` · ${m.nota}` : ""}
                        </span>
                        <span className="text-marino/55">
                          {fecha(m.creado_en)} · saldo {plata(m.saldo)}
                        </span>
                      </span>
                      <span className={`shrink-0 font-bold ${m.monto > 0 ? "text-[#c2410c]" : "text-[#15803d]"}`}>
                        {m.monto > 0 ? "+" : "−"}
                        {plata(Math.abs(m.monto))}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-xs text-marino/60">Sin movimientos en la cuenta.</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {elegido.telefono ? (
                <a
                  href={enlaceWhatsapp(
                    elegido.telefono,
                    elegido.saldo > 0
                      ? `Hola ${elegido.nombre.split(" ")[0]}, te escribo de ${a.comercio.nombre}. Te paso el resumen de tu cuenta: el saldo es ${plata(elegido.saldo)}. ¡Gracias!`
                      : `Hola ${elegido.nombre.split(" ")[0]}, te escribo de ${a.comercio.nombre}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-[#25d366] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  {elegido.saldo > 0 ? "Mandar resumen por WhatsApp" : "WhatsApp"}
                </a>
              ) : null}
              <FormCliente key={`editar-${elegido.id}`} cliente={elegido} textoBoton="Editar cliente" />
              {puede(a, "productos") && elegido.saldo === 0 ? (
                <form action={borrarCliente}>
                  <input type="hidden" name="id" value={elegido.id} />
                  <BotonEnviar enviando="Borrando…" className="rounded-lg px-3 py-1.5 text-xs text-marino/60 hover:bg-marino/5">
                    Borrar
                  </BotonEnviar>
                </form>
              ) : null}
            </div>
          </section>
        ) : null}
      </div>
    </>
  );
}
