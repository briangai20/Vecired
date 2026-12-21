import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FormComercio } from "@/app/(sitio)/comerciante/form-comercio";
import { Encabezado } from "@/components/panel/partes";
import { accesoPanel } from "@/lib/panel/acceso";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Abrir una sucursal" };

const MAX_LOCALES = 10;

// Abrir otra sucursal: el formulario del comercio, ya completo con los datos
// de este local (menos la dirección y el lugar en el mapa).
export default async function PaginaNuevaSucursal() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  if (a.rol !== "dueno" || a.fijo) redirect("/panel/sucursales");
  const supabase = await supabaseServidor();
  const [{ data: zonas }, { data: franjas }, { data: verificacion }] = await Promise.all([
    supabase.from("zonas").select("*").order("nombre"),
    supabase.from("horarios").select("dia, abre, cierra").eq("comercio_id", a.comercio.id).order("dia").order("abre"),
    supabase.from("verificaciones_comercio").select("*").eq("comercio_id", a.comercio.id).maybeSingle(),
  ]);
  const propios = a.locales.filter((l) => l.propio).length;

  return (
    <>
      <Encabezado titulo="Abrir una sucursal" detalle={`Otro local de ${a.comercio.nombre}. Tiene su dirección en el mapa, su stock, su caja y su equipo.`} />
      <Link href="/panel/sucursales" className="mb-4 inline-block text-sm underline">
        ← Volver a Sucursales
      </Link>
      {propios >= MAX_LOCALES ? (
        <p className="caja p-4 text-sm">Ya tenés {propios} locales. Para abrir más, escribinos a contacto@vecired.com.ar.</p>
      ) : (
        <section className="caja p-4 sm:p-6">
          <p className="mb-4 rounded-xl bg-(--t-capa) px-3 py-2 text-sm">
            Completamos los datos con los de <b>{a.comercio.nombre}</b>. Cambiá lo que sea distinto y marcá en el mapa dónde está la sucursal. La revisamos igual que tu primer local antes de mostrarla a los vecinos.
          </p>
          <FormComercio
            comercio={null}
            sucursalDe={a.comercio}
            zonas={zonas ?? []}
            franjas={(franjas ?? []).map((f) => ({ ...f, abre: f.abre.slice(0, 5), cierra: f.cierra.slice(0, 5) }))}
            verificacion={verificacion ? { ...verificacion, foto_local_url: null } : null}
          />
        </section>
      )}
    </>
  );
}
