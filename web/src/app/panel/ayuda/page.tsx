import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Encabezado } from "@/components/panel/partes";
import { Soporte } from "@/components/soporte";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { articulosPara } from "@/lib/panel/ayuda";
import { SECCIONES } from "@/lib/panel/secciones";
import { BuscarAyuda } from "./buscar-ayuda";

export const metadata: Metadata = { title: "Ayuda" };

export default async function PaginaAyuda({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const [{ q }, r] = await Promise.all([searchParams, accesoPanel()]);
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const buscado = typeof q === "string" ? q.slice(0, 80) : "";
  return (
    <>
      <Encabezado titulo="Ayuda" detalle="Cómo se hace cada cosa, paso a paso. Buscá con tus palabras o tocá una pregunta." />
      {/* La clave: si se llega con otra búsqueda desde el menú, arranca de nuevo. */}
      <BuscarAyuda key={buscado} articulos={articulosPara(SECCIONES, (s) => estadoSeccion(a, s), (m) => usa(a, m))} inicial={buscado} esDueno={a.rol === "dueno"} />
      <Soporte comercio={a.comercio} />
    </>
  );
}
