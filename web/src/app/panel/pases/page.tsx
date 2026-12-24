import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import type { ProductoConteo } from "@/lib/panel/conteo";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { nombreLocal } from "@/lib/panel/sucursales";
import { NuevoPase } from "./pasar";
import { TarjetaPase, type PaseVista } from "./tarjeta";
import { sumarCantidades, textoCantidad } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Pases entre sucursales" };

const ESTADOS = { recibido: "✔ Recibido", rechazado: "✖ Rechazado", cancelado: "Cancelado", pedido: "Pedido", enviado: "En camino" } as const;

// Pases entre sucursales del mismo dueño (supabase/52_pases_en_tres_pasos.sql).
// Cada sucursal toca solo su stock: pide, manda lo que le piden o recibe lo
// que le mandan, siempre desde su propio panel.
export default async function PaginaPases() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "pases")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;

  const supabase = await supabaseServidor();
  const c = a.comercio.id;
  const [{ data: otras }, { data: productos }, { data: pases }] = await Promise.all([
    supabase.rpc("otras_sucursales", { p_local: c }),
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, stock, unidad, modo, ubicacion").eq("comercio_id", c).eq("activo", true).order("nombre").range(d, h)),
    supabase.from("pases").select("*").or(`origen_id.eq.${c},destino_id.eq.${c}`).order("creado_en", { ascending: false }).limit(80),
  ]);
  // Lo que tiene cada otra sucursal (solo para ver y pedir).
  const catalogos = Object.fromEntries(
    await Promise.all(
      (otras ?? []).map(async (o) => {
        const { data } = await supabase.rpc("mercaderia_de", { p_local: c, p_otra: o.id });
        return [
          o.id,
          (data ?? []).map(
            (p): ProductoConteo => ({
              id: p.id,
              nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
              codigo: p.codigo,
              stock: p.stock,
              unidad: p.unidad,
              exacto: p.exacto,
              ubicacion: null,
              texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
            }),
          ),
        ] as const;
      }),
    ),
  );
  const propios: ProductoConteo[] = (productos ?? []).map((p) => ({
    id: p.id,
    nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
    codigo: p.codigo,
    stock: p.stock,
    unidad: p.unidad,
    exacto: p.modo === "exacto",
    ubicacion: p.ubicacion,
    texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
  }));
  const stockAca = Object.fromEntries(propios.map((p) => [p.id, p.exacto ? (p.stock ?? 0) : null]));

  // Nombre y dirección de las otras sucursales (también las dadas de baja, para el historial).
  const ids = [...new Set((pases ?? []).flatMap((p) => [p.origen_id, p.destino_id]))].filter((id) => id !== c);
  const { data: conNombre } = ids.length ? await supabase.from("comercios").select("id, nombre, direccion").in("id", ids) : { data: [] };
  const nombres = new Map([...(conNombre ?? []), ...(otras ?? [])].map((o) => [o.id, nombreLocal(o)]));
  const fecha = (f: string | null) => (f ? new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "");
  const vista = (p: NonNullable<typeof pases>[number]): PaseVista => ({
    id: p.id,
    otra: nombres.get(p.origen_id === c ? p.destino_id : p.origen_id) ?? "Otra sucursal",
    items: (Array.isArray(p.items) ? p.items : []) as PaseVista["items"],
    unidades: p.unidades,
    nota: p.nota,
    respuesta: p.respuesta,
    fecha: fecha(p.enviado_en ?? p.pedido_en ?? p.creado_en),
  });
  const lista = pases ?? [];
  const tePiden = lista.filter((p) => p.origen_id === c && p.estado === "pedido");
  const paraRecibir = lista.filter((p) => p.destino_id === c && p.estado === "enviado");
  const pediste = lista.filter((p) => p.destino_id === c && p.estado === "pedido");
  const enCamino = lista.filter((p) => p.origen_id === c && p.estado === "enviado");
  const terminados = lista.filter((p) => !["pedido", "enviado"].includes(p.estado)).slice(0, 30);
  const pendientes = tePiden.length + paraRecibir.length + pediste.length + enCamino.length;

  return (
    <>
      <Encabezado
        titulo="Pases entre sucursales"
        detalle="Pedile mercadería a otra sucursal o mandale de la tuya. Cada sucursal toca solo su stock: la que manda baja el suyo y la que recibe suma el suyo."
      />
      {otras?.length ? (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <NuevoPase local={nombreLocal(a.comercio)} otras={otras} catalogos={catalogos} propios={propios} />
          <div className="space-y-5">
            {tePiden.length || paraRecibir.length ? (
              <section className="caja p-4 sm:p-5">
                <h2 className="text-lg font-black">Te toca a vos</h2>
                <ul className="mt-2 space-y-3">
                  {tePiden.map((p) => (
                    <TarjetaPase key={p.id} pase={vista(p)} accion="despachar" stock={stockAca} />
                  ))}
                  {paraRecibir.map((p) => (
                    <TarjetaPase key={p.id} pase={vista(p)} accion="recibir" />
                  ))}
                </ul>
              </section>
            ) : null}
            {pediste.length || enCamino.length ? (
              <section className="caja p-4 sm:p-5">
                <h2 className="text-lg font-black">Esperando a la otra sucursal</h2>
                <ul className="mt-2 space-y-3">
                  {pediste.map((p) => (
                    <TarjetaPase key={p.id} pase={vista(p)} accion="cancelar-pedido" />
                  ))}
                  {enCamino.map((p) => (
                    <TarjetaPase key={p.id} pase={vista(p)} accion="cancelar-envio" />
                  ))}
                </ul>
              </section>
            ) : null}
            {!pendientes ? <p className="caja p-4 text-sm text-(--t-suave)">No hay pases pendientes.</p> : null}
            <Historial pases={terminados.map((p) => ({ ...vista(p), salio: p.origen_id === c, estado: p.estado }))} />
          </div>
        </div>
      ) : (
        <section className="caja p-4 sm:p-5">
          <h2 className="font-bold">No hay otra sucursal</h2>
          <p className="mt-1 text-sm text-(--t-suave)">Cuando el dueño abra otra sucursal, desde acá le vas a poder pedir mercadería o mandarle de la tuya.</p>
          {a.rol === "dueno" && !a.fijo ? (
            <Link href="/panel/sucursales/nueva" className="boton mt-3 inline-block rounded-xl px-4 py-2 text-sm font-semibold">
              Abrir una sucursal
            </Link>
          ) : null}
          {terminados.length ? (
            <div className="mt-5">
              <Historial pases={terminados.map((p) => ({ ...vista(p), salio: p.origen_id === c, estado: p.estado }))} />
            </div>
          ) : null}
        </section>
      )}
    </>
  );
}

function Historial({ pases }: { pases: (PaseVista & { salio: boolean; estado: keyof typeof ESTADOS })[] }) {
  if (!pases.length) return null;
  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-lg font-black">Lo que fue y vino</h2>
      <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
        {pases.map((p) => (
          <li key={p.id} className="py-2">
            <div className="flex items-start justify-between gap-2">
              <b className="min-w-0 break-words">{p.salio ? `→ A ${p.otra}` : `← De ${p.otra}`}</b>
              <span className={`shrink-0 text-xs font-semibold ${p.estado === "recibido" ? (p.salio ? "text-[#b42318]" : "text-[#15803d]") : "text-(--t-tenue)"}`}>
                {p.estado === "recibido" ? `${p.salio ? "−" : "+"}${sumarCantidades(p.items)}` : ESTADOS[p.estado]}
              </span>
            </div>
            <p className="text-xs text-(--t-suave)">
              {p.items
                .slice(0, 4)
                .map((i) => `${textoCantidad(i.cantidad, i.unidad)} ${i.nombre}`)
                .join(", ")}
              {p.items.length > 4 ? ` y ${p.items.length - 4} más` : ""}
            </p>
            <p className="text-xs text-(--t-tenue)">
              {p.fecha}
              {p.respuesta ? ` · ${p.respuesta}` : p.nota ? ` · ${p.nota}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
