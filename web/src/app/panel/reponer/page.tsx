import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { ultimosCostos } from "@/lib/panel/consultas";
import { esperasDe } from "@/lib/panel/esperas";
import { hayQueReponer, hoyAR, textoDias } from "@/lib/panel/gestion";
import { plata } from "@/lib/formato";
import { deMas, planReposicion, textoDura, textoRitmo, visitas } from "@/lib/panel/reposicion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { ListaMinimos } from "./lista-minimos";
import { MinimoParaTodos } from "./minimo-todos";
import { PedidoProveedor } from "./pedido";
import { redondear3, textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Qué reponer" };

// Lo que se terminó y lo que bajó de su stock mínimo, agrupado por proveedor,
// con el pedido listo para mandar por WhatsApp. Cuando un producto cruza su
// mínimo, además le llega un aviso al dueño (campanita y notificación).
export default async function PaginaReponer() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "reponer")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const hace30 = new Date(new Date(`${hoyAR().fecha}T00:00:00-03:00`).getTime() - 30 * 86_400_000).toISOString();
  const [{ data: productos }, { data: proveedores }, { data: compras }, { data: pedidos }, { data: vendidos }, { data: retiradas }, costos, { data: usados }, { data: recetas }, esperas] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, stock, stock_minimo, stock_maximo, unidad, modo, proveedor_id, activo").eq("comercio_id", a.comercio.id).eq("modo", "exacto").order("nombre").range(d, h)),
    supabase.from("proveedores").select("id, nombre, contacto, whatsapp, dias").eq("comercio_id", a.comercio.id).order("nombre"),
    // La última compra de cada proveedor: al cargarla se borra el "Ya lo pedí".
    supabase.from("compras").select("proveedor_id, creada_en").eq("comercio_id", a.comercio.id).order("creada_en", { ascending: false }).limit(300),
    // "Ya lo pedí" de cada proveedor (lo ve todo el equipo).
    supabase.from("pedidos_proveedor").select("proveedor_id, items, creado_en").eq("comercio_id", a.comercio.id).eq("estado", "pedido"),
    // Lo vendido en el local en 30 días, para sugerir mínimos solos.
    paginado((d, h) =>
      supabase
        .from("venta_items")
        .select("producto_id, cantidad, ventas!inner(comercio_id, creada_en, anulada_en)")
        .eq("ventas.comercio_id", a.comercio.id)
        .gte("ventas.creada_en", hace30)
        .is("ventas.anulada_en", null)
        .not("producto_id", "is", null)
        .order("id")
        .range(d, h),
    ),
    // Y lo que retiraron de las reservas de VeciRed.
    paginado((d, h) =>
      supabase
        .from("reservas")
        .select("producto_id, cantidad")
        .eq("comercio_id", a.comercio.id)
        .eq("estado", "retirada")
        .gte("creada_en", hace30)
        .not("producto_id", "is", null)
        .order("id")
        .range(d, h),
    ),
    // El último precio de compra, para estimar cuánto sale cada pedido.
    ultimosCostos(supabase, a.comercio.id),
    // Los ingredientes que se fueron en recetas también cuentan como ritmo de venta.
    usa(a, "recetas") ? paginado((d, h) => supabase.from("insumos_usados").select("insumo_id, cantidad").eq("comercio_id", a.comercio.id).gte("creada_en", hace30).order("id").range(d, h)) : Promise.resolve({ data: [] }),
    // Lo que se elabora en el local no se le pide a un proveedor.
    usa(a, "recetas") ? supabase.from("recetas").select("producto_id").eq("comercio_id", a.comercio.id).eq("forma", "tanda").limit(1000) : Promise.resolve({ data: [] }),
    // Cuántos clientes esperan lo agotado ("Avisame cuando haya").
    usa(a, "espera") ? esperasDe(supabase, a.comercio.id) : new Map<number, number>(),
  ]);
  const vendido30 = new Map<number, number>();
  const deRecetas = (usados ?? []).map((u) => ({ producto_id: u.insumo_id, cantidad: u.cantidad }));
  for (const v of [...(vendidos ?? []), ...(retiradas ?? []), ...deRecetas]) if (v.producto_id) vendido30.set(v.producto_id, redondear3((vendido30.get(v.producto_id) ?? 0) + Number(v.cantidad)));
  const pedidoDe = new Map((pedidos ?? []).map((p) => [p.proveedor_id, { en: p.creado_en, items: p.items }]));
  const ps = productos ?? [];
  const provs = proveedores ?? [];
  const ultimaCompra = new Map<number | null, string>();
  for (const c of compras ?? []) if (!ultimaCompra.has(c.proveedor_id)) ultimaCompra.set(c.proveedor_id, c.creada_en);
  const hoy = hoyAR().semana;
  // Cuánto se vende de cada producto y cuándo vuelve su proveedor: así se
  // sugiere cuánto pedir y se avisa lo que se termina antes de la entrega.
  const visitasDe = new Map(provs.map((pv) => [pv.id, visitas(pv.dias, hoy)]));
  const sinDias = visitas([], hoy);
  // El máximo cuenta solo si el comercio usa esa función.
  const conMaximo = usa(a, "maximo");
  const maximoDe = (p: (typeof ps)[number]) => (conMaximo && p.stock_maximo != null ? Number(p.stock_maximo) : null);
  const plan = new Map(ps.map((p) => [p.id, planReposicion({ stock: p.stock ?? 0, minimo: p.stock_minimo, maximo: maximoDe(p), vendido30: vendido30.get(p.id) ?? 0, unidad: p.unidad }, (p.proveedor_id ? visitasDe.get(p.proveedor_id) : null) ?? sinDias)]));
  const seElabora = new Set((recetas ?? []).map((r) => r.producto_id));
  const todosBajos = ps.filter((p) => hayQueReponer(p) || plan.get(p.id)!.seTermina);
  const bajos = todosBajos.filter((p) => !seElabora.has(p.id));
  const elaborar = todosBajos.filter((p) => seElabora.has(p.id));
  const grupos = [
    ...provs.map((pv) => ({ pv, items: bajos.filter((p) => p.proveedor_id === pv.id) })),
    { pv: null, items: bajos.filter((p) => !provs.some((pv) => pv.id === p.proveedor_id)) },
  ]
    .filter((g) => g.items.length)
    // Primero el que pasa hoy.
    .map((g) => ({ ...g, hoy: !!g.pv?.dias.includes(hoy) }))
    .sort((x, y) => Number(y.hoy) - Number(x.hoy));
  const item = (p: (typeof ps)[number]) => {
    const x = plan.get(p.id)!;
    return {
      id: p.id,
      nombre: p.nombre,
      codigo: p.codigo,
      unidad: p.unidad,
      stock: p.stock ?? 0,
      minimo: p.stock_minimo,
      maximo: x.tope,
      quedaCorto: x.quedaCorto,
      activo: p.activo,
      sugerido: x.sugerido,
      costo: costos.get(p.id) ?? null,
      ritmo: x.porDia ? [textoRitmo(x.porDia, p.unidad), textoDura(x.duraDias)].filter(Boolean).join(" · ") : null,
      seTermina: !hayQueReponer(p) && x.seTermina,
      esperan: esperas.get(p.id) ?? 0,
    };
  };
  const catalogo = ps.map((p) => ({ ...item(p), proveedor: p.proveedor_id }));
  const listaProveedores = provs.map((pv) => ({ id: pv.id, nombre: pv.nombre }));
  const sobran = ps
    .map((p) => ({ id: p.id, nombre: p.nombre, unidad: p.unidad, stock: p.stock ?? 0, sobra: deMas(p.stock ?? 0, p.stock_minimo, maximoDe(p)), plata: (costos.get(p.id) ?? 0) * deMas(p.stock ?? 0, p.stock_minimo, maximoDe(p)) }))
    .filter((p) => p.sobra > 0)
    .sort((x, y) => y.plata - x.plata || x.nombre.localeCompare(y.nombre, "es"));
  const plataDeMas = sobran.reduce((n, p) => n + p.plata, 0);
  const sinMinimo = ps.filter((p) => p.stock_minimo == null).length;

  return (
    <>
      <Encabezado
        titulo="Qué reponer"
        detalle="Lo que se terminó, lo que bajó del mínimo y lo que se va a terminar antes de que vuelva el proveedor. Te sugerimos cuánto pedir según lo que vendés por día y los días que pasa cada proveedor."
        acciones={
          <>
            <Link href="/panel/reponer/pedidos" className="rounded-xl border border-marino/20 px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
              Historial de pedidos
            </Link>
            <Link href="/panel/compras" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
              Cargar lo que llegó
            </Link>
          </>
        }
      />

      {ps.length ? (
        <div className={`caja mb-4 flex flex-wrap items-center gap-3 p-4 ${sinMinimo ? "border-l-4 border-naranja" : ""}`}>
          <p className="min-w-0 flex-1 basis-64 text-sm">
            {sinMinimo ? (
              <>
                <b>{sinMinimo === 1 ? "1 producto no tiene" : `${sinMinimo} productos no tienen`} stock mínimo.</b> Sin mínimo, te avisamos recién cuando se termina; con
                mínimo, antes.
              </>
            ) : (
              <>
                <b>El mismo mínimo para todos.</b> Si preferís, ponéselo a todos los productos de una vez.
              </>
            )}
          </p>
          <MinimoParaTodos sinMinimo={sinMinimo} total={ps.length} />
        </div>
      ) : null}

      {elaborar.length ? (
        <section className="caja mb-4 p-4 sm:p-5">
          <h2 className="text-base font-bold">Para elaborar</h2>
          <p className="text-xs text-marino/60">Lo hacés vos: anotá la tanda en Recetas y se suma al stock.</p>
          <ul className="mt-2 divide-y divide-marino/10 text-sm">
            {elaborar.map((p) => {
              const x = item(p);
              return (
                <li key={p.id} className="flex items-start justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <b className="break-words">{p.nombre}</b>
                    <span className="block text-xs text-marino/60">{[`hay ${textoCantidad(x.stock, p.unidad)}`, x.ritmo].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-xs font-semibold">hacé {textoCantidad(x.sugerido, p.unidad)}</span>
                </li>
              );
            })}
          </ul>
          <Link href="/panel/recetas" className="mt-2 inline-block text-sm font-semibold underline">
            Ir a Recetas
          </Link>
        </section>
      ) : null}

      {grupos.length ? (
        <div className={`gap-4 [&>*]:mb-4 [&>*]:break-inside-avoid ${grupos.length > 1 ? "lg:columns-2" : ""}`}>
          {grupos.map(({ pv, items, hoy: pasaHoy }) => (
            <section key={pv?.id ?? "sin"} className={`caja p-4 sm:p-5 ${pasaHoy ? "ring-2 ring-[#25d366]/50" : ""}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="flex flex-wrap items-center gap-2 text-base font-bold">
                    {pv ? pv.nombre : "Sin proveedor asignado"}
                    {pasaHoy ? <span className="rounded-full bg-[#15803d]/12 px-2 py-0.5 text-xs font-semibold text-[#15803d]">Pasa hoy</span> : null}
                  </h2>
                  {pv ? (
                    <p className="text-xs text-marino/60">
                      {[pv.contacto, pv.whatsapp, pv.dias.length ? `pasa ${textoDias(pv.dias).toLowerCase()}` : null].filter(Boolean).join(" · ")}
                    </p>
                  ) : (
                    <p className="text-xs text-marino/60">Elegí a quién se los pedís y pasan a la tarjeta de ese proveedor.</p>
                  )}
                </div>
                <span className="shrink-0 rounded-full bg-[#c2410c]/10 px-2 py-0.5 text-xs font-bold text-[#c2410c]">{items.length}</span>
              </div>
              <PedidoProveedor
                comercio={a.comercio.nombre}
                pedidoGuardado={pedidoDe.get(pv?.id ?? null) ?? null}
                ultimaCompra={ultimaCompra.get(pv?.id ?? null) ?? null}
                proveedor={pv ? { id: pv.id, contacto: pv.contacto, whatsapp: pv.whatsapp } : null}
                items={items.map(item)}
                proveedores={listaProveedores}
                catalogo={catalogo}
              />
            </section>
          ))}
        </div>
      ) : elaborar.length ? null : (
        <div className="caja p-8 text-center">
          <p className="text-3xl">✅</p>
          <p className="mt-2 font-semibold">No hay nada para reponer</p>
          <p className="mt-1 text-sm text-marino/65">
            {ps.length ? "Ningún producto está sin stock ni por debajo de su mínimo." : "Los productos con cantidad exacta van a aparecer acá cuando se terminen o bajen del mínimo."}
          </p>
        </div>
      )}

      {sobran.length ? (
        <details className="caja mt-5 p-4 sm:p-5">
          <summary className="cursor-pointer text-base font-bold">
            Pasados del máximo ({sobran.length}){plataDeMas ? ` · ${plata(plataDeMas)} de más` : ""}
          </summary>
          <p className="mt-1 text-sm text-marino/65">Tenés más de lo que te pusiste como tope: por ahora no hace falta comprarlos.</p>
          <ul className="mt-2 divide-y divide-marino/10 text-sm">
            {sobran.slice(0, 50).map((p) => (
              <li key={p.id} className="flex items-start justify-between gap-3 py-2">
                <span className="min-w-0">
                  <b className="break-words">{p.nombre}</b>
                  <span className="block text-xs text-marino/60">hay {textoCantidad(p.stock, p.unidad)}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold">
                  {textoCantidad(p.sobra, p.unidad)} de más{p.plata ? ` · ${plata(p.plata)}` : ""}
                </span>
              </li>
            ))}
          </ul>
          {sobran.length > 50 ? <p className="mt-2 text-xs text-marino/60">Y {sobran.length - 50} más.</p> : null}
        </details>
      ) : null}

      {ps.length ? (
        <details className="caja mt-5 p-4 sm:p-5" open={sinMinimo === ps.length}>
          <summary className="cursor-pointer text-base font-bold">{conMaximo ? "Mínimos, máximos" : "Mínimos"} y proveedores de cada producto</summary>
          <p className="mt-1 text-sm text-marino/65">
            El mínimo es la cantidad con la que querés que te avisemos.{conMaximo ? " El máximo es hasta cuánto querés tener: nunca te sugerimos pedir más que eso (vacío, sin tope)." : ""} El proveedor sirve para armar el pedido. Lo que cambies queda marcado y se guarda recién cuando tocás “Guardar cambios”.
          </p>
          <ListaMinimos
            productos={ps.map((p) => ({ id: p.id, nombre: p.nombre, unidad: p.unidad, stock: p.stock ?? 0, minimo: p.stock_minimo, maximo: p.stock_maximo == null ? null : Number(p.stock_maximo), proveedor: p.proveedor_id, vendido30: vendido30.get(p.id) ?? 0 }))}
            proveedores={listaProveedores}
            conMaximo={conMaximo}
          />
        </details>
      ) : null}
    </>
  );
}
