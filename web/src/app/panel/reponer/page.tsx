import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonEnviar } from "@/components/boton-enviar";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { cuantoPedir, hayQueReponer, hoyAR, textoDias } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { minimoParaTodos } from "../gestion-acciones";
import { ListaMinimos } from "./lista-minimos";
import { PedidoProveedor } from "./pedido";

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
  const [{ data: productos }, { data: proveedores }, { data: compras }, { data: pedidos }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, codigo, stock, stock_minimo, modo, proveedor_id, activo").eq("comercio_id", a.comercio.id).eq("modo", "exacto").order("nombre").range(d, h)),
    supabase.from("proveedores").select("id, nombre, contacto, whatsapp, dias").eq("comercio_id", a.comercio.id).order("nombre"),
    // La última compra de cada proveedor: al cargarla se borra el "Ya lo pedí".
    supabase.from("compras").select("proveedor_id, creada_en").eq("comercio_id", a.comercio.id).order("creada_en", { ascending: false }).limit(300),
    // "Ya lo pedí" de cada proveedor (lo ve todo el equipo).
    supabase.from("pedidos_proveedor").select("proveedor_id, items, creado_en").eq("comercio_id", a.comercio.id),
  ]);
  const pedidoDe = new Map((pedidos ?? []).map((p) => [p.proveedor_id, { en: p.creado_en, items: p.items }]));
  const ps = productos ?? [];
  const provs = proveedores ?? [];
  const ultimaCompra = new Map<number | null, string>();
  for (const c of compras ?? []) if (!ultimaCompra.has(c.proveedor_id)) ultimaCompra.set(c.proveedor_id, c.creada_en);
  const bajos = ps.filter(hayQueReponer);
  const hoy = hoyAR().semana;
  const grupos = [
    ...provs.map((pv) => ({ pv, items: bajos.filter((p) => p.proveedor_id === pv.id) })),
    { pv: null, items: bajos.filter((p) => !provs.some((pv) => pv.id === p.proveedor_id)) },
  ]
    .filter((g) => g.items.length)
    // Primero el que pasa hoy.
    .map((g) => ({ ...g, hoy: !!g.pv?.dias.includes(hoy) }))
    .sort((x, y) => Number(y.hoy) - Number(x.hoy));
  const item = (p: (typeof ps)[number]) => ({ id: p.id, nombre: p.nombre, codigo: p.codigo, stock: p.stock ?? 0, minimo: p.stock_minimo, activo: p.activo, sugerido: cuantoPedir(p) });
  const catalogo = ps.map((p) => ({ ...item(p), proveedor: p.proveedor_id }));
  const listaProveedores = provs.map((pv) => ({ id: pv.id, nombre: pv.nombre }));
  const sinMinimo = ps.filter((p) => p.stock_minimo == null).length;

  return (
    <>
      <Encabezado
        titulo="Qué reponer"
        detalle="Lo que se terminó y lo que bajó de su stock mínimo. Te sugerimos cuánto pedir para llegar al doble del mínimo. Cuando algo cruza el mínimo, te avisamos."
        acciones={
          <Link href="/panel/compras" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
            Cargar lo que llegó
          </Link>
        }
      />

      {sinMinimo ? (
        <div className="caja mb-4 flex flex-wrap items-center gap-3 border-l-4 border-naranja p-4">
          <p className="min-w-0 flex-1 basis-64 text-sm">
            <b>{sinMinimo === 1 ? "1 producto no tiene" : `${sinMinimo} productos no tienen`} stock mínimo.</b> Sin mínimo, te avisamos recién cuando se termina; con mínimo,
            antes.
          </p>
          <form action={minimoParaTodos} className="flex items-center gap-2 text-sm">
            <label className="flex items-center gap-1.5">
              Ponerles
              <input name="minimo" type="number" min={1} max={9999} defaultValue={3} className="campo w-20 py-1.5" />
            </label>
            <BotonEnviar enviando="Guardando…" className="boton rounded-xl px-3 py-2 text-sm font-semibold">
              a todos
            </BotonEnviar>
          </form>
        </div>
      ) : null}

      {grupos.length ? (
        <div className="grid items-start gap-4 lg:grid-cols-2">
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
      ) : (
        <div className="caja p-8 text-center">
          <p className="text-3xl">✅</p>
          <p className="mt-2 font-semibold">No hay nada para reponer</p>
          <p className="mt-1 text-sm text-marino/65">
            {ps.length ? "Ningún producto está sin stock ni por debajo de su mínimo." : "Los productos con cantidad exacta van a aparecer acá cuando se terminen o bajen del mínimo."}
          </p>
        </div>
      )}

      {ps.length ? (
        <details className="caja mt-5 p-4 sm:p-5" open={sinMinimo === ps.length}>
          <summary className="cursor-pointer text-base font-bold">Mínimos y proveedores de cada producto</summary>
          <p className="mt-1 text-sm text-marino/65">
            El mínimo es la cantidad con la que querés que te avisemos. El proveedor sirve para armar el pedido. Todo se guarda solo, sin tocar ningún botón.
          </p>
          <ListaMinimos
            productos={ps.map((p) => ({ id: p.id, nombre: p.nombre, stock: p.stock ?? 0, minimo: p.stock_minimo, proveedor: p.proveedor_id }))}
            proveedores={listaProveedores}
          />
        </details>
      ) : null}
    </>
  );
}
