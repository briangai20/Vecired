import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { PasarMercaderia } from "./pasar";

export const metadata: Metadata = { title: "Pases entre locales" };

type Item = { nombre: string; cantidad: number };

// Mandar mercadería de este local a otro del mismo dueño, y lo que se pasó.
export default async function PaginaPases() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "pases")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;

  // Solo entre locales del mismo dueño (la base lo vuelve a controlar).
  const destinos = a.locales.filter((l) => l.id !== a.comercio.id && (a.rol !== "dueno" || l.propio));
  const nombres = new Map(a.locales.map((l) => [l.id, l.nombre]));
  const supabase = await supabaseServidor();
  const c = a.comercio.id;
  const [{ data: productos }, { data: pases }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, stock, modo, ubicacion").eq("comercio_id", c).eq("activo", true).order("nombre").range(d, h)),
    supabase.from("pases").select("id, origen_id, destino_id, items, unidades, nota, creado_en").or(`origen_id.eq.${c},destino_id.eq.${c}`).order("creado_en", { ascending: false }).limit(30),
  ]);
  const fecha = (f: string) => new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

  return (
    <>
      <Encabezado titulo="Pases entre locales" detalle="Mandá mercadería de un local a otro: baja el stock en uno y sube en el otro, y queda anotado en los dos." />
      {destinos.length ? (
        <div className="grid gap-5 lg:grid-cols-2 lg:items-start">
          <PasarMercaderia
            origen={a.comercio.nombre}
            destinos={destinos}
            productos={(productos ?? []).map((p) => ({
              id: p.id,
              nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
              codigo: p.codigo,
              stock: p.stock,
              exacto: p.modo === "exacto",
              ubicacion: p.ubicacion,
              texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
            }))}
          />
          <Historial pases={pases ?? []} actual={c} nombres={nombres} fecha={fecha} />
        </div>
      ) : (
        <>
          <section className="caja p-4 sm:p-5">
            <h2 className="font-bold">Para pasar mercadería necesitás otro local</h2>
            <p className="mt-1 text-sm text-(--t-suave)">Cuando abras una sucursal, desde acá vas a poder mandarle mercadería y ver todo lo que fue y vino.</p>
            {a.rol === "dueno" ? (
              <Link href="/panel/sucursales/nueva" className="boton mt-3 inline-block rounded-xl px-4 py-2 text-sm font-semibold">
                Abrir una sucursal
              </Link>
            ) : null}
          </section>
          {pases?.length ? (
            <div className="mt-5">
              <Historial pases={pases} actual={c} nombres={nombres} fecha={fecha} />
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function Historial({
  pases,
  actual,
  nombres,
  fecha,
}: {
  pases: { id: number; origen_id: number; destino_id: number; items: unknown; unidades: number; nota: string | null; creado_en: string }[];
  actual: number;
  nombres: Map<number, string>;
  fecha: (f: string) => string;
}) {
  return (
    <section className="caja p-4 sm:p-5">
      <h2 className="text-lg font-black">Lo que fue y vino</h2>
      {pases.length ? (
        <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
          {pases.map((p) => {
            const salio = p.origen_id === actual;
            const otro = nombres.get(salio ? p.destino_id : p.origen_id) ?? "otro local";
            const items = (Array.isArray(p.items) ? p.items : []) as Item[];
            return (
              <li key={p.id} className="py-2">
                <div className="flex items-start justify-between gap-2">
                  <b className="min-w-0 break-words">{salio ? `→ A ${otro}` : `← De ${otro}`}</b>
                  <span className={`shrink-0 font-semibold ${salio ? "text-[#b42318]" : "text-[#15803d]"}`}>
                    {salio ? "−" : "+"}
                    {p.unidades} u.
                  </span>
                </div>
                <p className="text-xs text-(--t-suave)">
                  {items
                    .slice(0, 4)
                    .map((i) => `${i.cantidad} ${i.nombre}`)
                    .join(", ")}
                  {items.length > 4 ? ` y ${items.length - 4} más` : ""}
                </p>
                <p className="text-xs text-(--t-tenue)">
                  {fecha(p.creado_en)}
                  {p.nota ? ` · ${p.nota}` : ""}
                </p>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-(--t-suave)">Todavía no pasaste mercadería.</p>
      )}
    </section>
  );
}
