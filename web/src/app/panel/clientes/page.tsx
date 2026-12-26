import type { Metadata } from "next";
import { AvisoCorreccion } from "@/components/aviso-correccion";
import { ConVoz } from "@/components/con-voz";
import { nombrePago } from "@/lib/panel/pagos";
import { buscarClientes } from "@/lib/panel/buscar-clientes";
import { todas } from "@/lib/supabase/todas";
import { VerMas } from "@/components/panel/ver-mas";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Dato, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { DIAS_FIADO_VIEJO, deudores } from "@/lib/panel/fiado";
import { nombreMedio } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { borrarCliente } from "../gestion-acciones";
import { FormCliente, FormCobro } from "./formularios";
import { RecordarFiado, UltimoRecordatorio } from "./recordar";

export const metadata: Metadata = { title: "Clientes y cuenta corriente" };

const MAX = 200;
const ULTIMAS_COMPRAS = 15;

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
  const c0 = a.comercio.id;
  // Los que deben (con desde cuándo) siempre; el resto de los clientes se
  // muestra de a 200, para que ande igual con miles. Al buscar se traen todos y
  // se compara acá: la base distingue los acentos ("Pérez" no encontraba "Perez").
  const deuda = await deudores(supabase, c0);
  const filtroDeuda = ver === "deben" || ver === "viejos";
  const idsDeuda = [...deuda.entries()].filter(([, d]) => ver !== "viejos" || d.dias >= DIAS_FIADO_VIEJO).map(([id]) => id);
  const buscado = q.trim();
  const consulta = () => {
    const c = supabase.from("clientes").select("id, nombre, telefono, documento, limite, nota", { count: "exact" }).eq("comercio_id", c0);
    return (filtroDeuda ? c.in("id", idsDeuda.length ? idsDeuda : [0]) : c).order("nombre").order("id");
  };
  const traerClientes = async () => {
    if (!buscado) return { ...(await consulta().limit(MAX)), hallado: null };
    const hallado = buscarClientes(await todas((d, h) => consulta().range(d, h)), buscado);
    return { data: hallado.lista.slice(0, MAX), count: hallado.lista.length, hallado };
  };
  const [{ data: clientes, count: cuantos, hallado }, { count: totalClientes }, { data: movs }, { data: suelto }, { data: compras }] = await Promise.all([
    traerClientes(),
    supabase.from("clientes").select("id", { count: "exact", head: true }).eq("comercio_id", c0),
    elegidoId
      ? supabase.from("cuenta_movimientos").select("id, tipo, monto, medio_pago, nota, creado_en").eq("cliente_id", elegidoId).order("creado_en", { ascending: true }).limit(500)
      : Promise.resolve({ data: [] }),
    // El elegido puede no estar en la lista (por la búsqueda o por el límite).
    elegidoId ? supabase.from("clientes").select("id, nombre, telefono, documento, limite, nota").eq("comercio_id", c0).eq("id", elegidoId).maybeSingle() : Promise.resolve({ data: null }),
    // Lo que compró en el mostrador (pagado o fiado), con lo que devolvió.
    elegidoId
      ? supabase
          .from("ventas")
          .select("id, numero, total, medio_pago, medio2, monto2, creada_en, anulada_en, devoluciones(id, total, medio_pago, creada_en)")
          .eq("comercio_id", c0)
          .eq("cliente_id", elegidoId)
          .order("creada_en", { ascending: false })
          .limit(ULTIMAS_COMPRAS)
      : Promise.resolve({ data: [] }),
  ]);
  // Saldo a favor (negativo) de los que se muestran: no está entre los que deben.
  const mostrados = [...(clientes ?? []), ...(suelto && !(clientes ?? []).some((x) => x.id === suelto.id) ? [suelto] : [])];
  const { data: aFavor } = await supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", c0).lt("saldo", 0).in("cliente_id", mostrados.map((x) => x.id).concat(0));
  const saldo = new Map<number, number>([...(aFavor ?? []).map((s) => [s.cliente_id, Number(s.saldo)] as const), ...[...deuda].map(([id, d]) => [id, d.saldo] as const)]);
  const armar = (c: (typeof mostrados)[number]) => ({ ...c, limite: c.limite == null ? null : Number(c.limite), saldo: saldo.get(c.id) ?? 0, dias: deuda.get(c.id)?.dias ?? 0, desde: deuda.get(c.id)?.desde ?? null });
  const lista = (clientes ?? []).map(armar).sort((x, y) => (filtroDeuda ? y.dias - x.dias || y.saldo - x.saldo : 0));
  const elegido = suelto ? armar(suelto) : null;
  const totalDeuda = [...deuda.values()].reduce((t, d) => t + d.saldo, 0);
  const viejos = [...deuda.values()].filter((d) => d.dias >= DIAS_FIADO_VIEJO);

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
        titulo="Clientes y cuenta corriente"
        detalle="Anotá lo que te deben y cobralo de a poco. Para sumarle una compra, en el mostrador elegí “Cuenta corriente” y el cliente."
        acciones={<FormCliente textoBoton="+ Cliente nuevo" />}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:max-w-3xl">
        <Dato titulo="Te deben en total" valor={plata(totalDeuda)} detalle={`${deuda.size} ${deuda.size === 1 ? "cliente" : "clientes"} con deuda`} alerta={totalDeuda > 0} />
        <Dato
          titulo={`Deben hace más de ${DIAS_FIADO_VIEJO} días`}
          valor={String(viejos.length)}
          detalle={viejos.length ? plata(viejos.reduce((t, d) => t + d.saldo, 0)) : "Nadie atrasado"}
          href={viejos.length ? "/panel/clientes?ver=viejos" : undefined}
          alerta={viejos.length > 0}
        />
        <Dato titulo="Clientes" valor={String(totalClientes ?? 0)} detalle="cargados" />
      </div>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[1fr_26rem]">
        <section className={`caja p-4 sm:p-5 ${elegido ? "order-2 xl:order-1" : ""}`}>
          <form className="flex flex-wrap items-center gap-2" action="/panel/clientes">
            <ConVoz enviar className="min-w-0 flex-1">
              <input name="q" type="search" defaultValue={q} placeholder="Nombre o teléfono" aria-label="Buscar cliente" className="campo py-2 pr-12" />
            </ConVoz>
            {ver ? <input type="hidden" name="ver" value={ver} /> : null}
            <button className="rounded-xl border border-marino/20 px-3 py-2 text-sm font-semibold hover:bg-marino/5">Buscar</button>
          </form>
          <div className="mt-2 flex gap-1.5 text-xs">
            {[
              [undefined, "Todos"],
              ["deben", "Con deuda"],
              ["viejos", `Más de ${DIAS_FIADO_VIEJO} días`],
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
          {hallado?.aprox ? <AvisoCorreccion q={buscado} corregida={hallado.corregida} className="mt-3" /> : null}
          {lista.length ? (
            <VerMas inicial={15} className="mt-3 divide-y divide-marino/10">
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
                      {c.saldo > 0 ? <UltimoRecordatorio comercio={c0} cliente={c.id} /> : null}
                    </span>
                    {c.saldo > 0 ? (
                      <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-bold ${c.limite && c.saldo > c.limite ? "bg-[#c92a2a]/12 text-[#c92a2a]" : "bg-[#c2410c]/10 text-[#c2410c]"}`}>
                        Debe {plata(c.saldo)}
                        {c.dias >= DIAS_FIADO_VIEJO ? <span className="block text-[10px] font-semibold">hace {c.dias} días</span> : null}
                      </span>
                    ) : c.saldo < 0 ? (
                      <span className="shrink-0 rounded-full bg-[#15803d]/10 px-2 py-0.5 text-xs font-bold text-[#15803d]">A favor {plata(-c.saldo)}</span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-marino/5 px-2 py-0.5 text-xs text-marino/60">Al día</span>
                    )}
                  </Link>
                </li>
              ))}
            </VerMas>
          ) : null}
          {lista.length && (cuantos ?? 0) > lista.length ? (
            <p className="mt-2 text-xs text-marino/60">
              Mostrando {lista.length} de {cuantos}. Buscá por nombre o teléfono para encontrar al resto.
            </p>
          ) : null}
          {lista.length ? null : (
            <p className="mt-4 text-sm text-marino/65">{ver === "viejos" ? "Nadie debe hace más de " + DIAS_FIADO_VIEJO + " días." : totalClientes ? "No hay clientes con esa búsqueda." : "Todavía no hay clientes. Sumalos con “Cliente nuevo” o desde el mostrador, al venderles."}</p>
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
              <p className="text-xs text-marino/60">{elegido.limite ? `Límite de cuenta corriente ${plata(elegido.limite)}` : "Cuenta corriente sin límite"}</p>
              {elegido.saldo > 0 && elegido.desde ? (
                <p className={`mt-1 text-xs font-semibold ${elegido.dias >= DIAS_FIADO_VIEJO ? "text-[#c92a2a]" : "text-marino/70"}`}>
                  Debe desde el {new Date(elegido.desde).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "long" })} (
                  {elegido.dias === 0 ? "hoy" : elegido.dias === 1 ? "hace 1 día" : `hace ${elegido.dias} días`})
                </p>
              ) : null}
            </div>

            {elegido.saldo > 0 ? (
              <RecordarFiado
                key={`recordar-${elegido.id}`}
                comercio={{ id: c0, nombre: a.comercio.nombre }}
                cliente={{ id: elegido.id, nombre: elegido.nombre, telefono: elegido.telefono }}
                saldo={elegido.saldo}
                desde={elegido.desde}
                dias={elegido.dias}
              />
            ) : null}

            <FormCobro key={`cobro-${elegido.id}`} cliente={elegido.id} saldo={elegido.saldo} />

            <div>
              <p className="text-sm font-bold">Movimientos</p>
              {cuenta.length ? (
                <ul className="mt-1 max-h-72 divide-y divide-marino/10 overflow-y-auto">
                  {[...cuenta].reverse().map((m) => (
                    <li key={m.id} className="flex items-center gap-2 py-1.5 text-xs">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold">
                          {m.tipo === "pago" ? `Pagó en ${nombreMedio(m.medio_pago ?? "efectivo").toLowerCase()}` : m.tipo === "anulacion" ? "Venta anulada" : m.tipo === "devolucion" ? "Devolución" : "Compra a cuenta corriente"}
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

            {compras?.length ? (
              <div>
                <p className="text-sm font-bold">Últimas compras</p>
                <ul className="mt-1 max-h-72 divide-y divide-marino/10 overflow-y-auto">
                  {compras.map((v) => {
                    const devuelto = v.devoluciones.reduce((t, d) => t + Number(d.total), 0);
                    return (
                      <li key={v.id}>
                        <Link href={`/panel/comprobante/${v.numero}`} className="flex items-center gap-2 rounded-lg px-1 py-1.5 text-xs hover:bg-marino/5">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">
                              N.º {String(v.numero).padStart(5, "0")} · {nombrePago(v)}
                              {v.anulada_en ? " · anulada" : ""}
                            </span>
                            <span className="text-marino/55">{fecha(v.creada_en)}</span>
                            {v.devoluciones.map((d) => (
                              <span key={d.id} className="block font-semibold text-[#15803d]">
                                Devolvió {plata(Number(d.total))} el {fecha(d.creada_en)} ({d.medio_pago === "cuenta" ? "a la cuenta" : nombreMedio(d.medio_pago).toLowerCase()})
                              </span>
                            ))}
                          </span>
                          <span className={`shrink-0 text-right font-bold ${v.anulada_en ? "text-marino/40 line-through" : ""}`}>
                            {plata(Number(v.total))}
                            {devuelto && !v.anulada_en ? <span className="block text-[10px] font-semibold text-marino/55">quedó {plata(Number(v.total) - devuelto)}</span> : null}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-2">
              {elegido.telefono && elegido.saldo <= 0 ? (
                <BotonWhatsapp telefono={elegido.telefono} texto={`Hola ${elegido.nombre.split(" ")[0]}, te escribo de ${a.comercio.nombre}.`} className="rounded-lg bg-[#25d366] px-3 py-1.5 text-xs font-semibold text-white">
                  WhatsApp
                </BotonWhatsapp>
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
