import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { Listas } from "./listas";

export const metadata: Metadata = { title: "Listas de precios" };

// Listas de precios: minorista, mayorista o precio especial para algunos
// clientes (supabase/54_listas_de_precios.sql). En el mostrador se elige con
// qué lista cobrar; si el cliente tiene la suya, se pone sola.
export default async function PaginaListas() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "listas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: listas }, { data: fijos }, { data: clientes }] = await Promise.all([
    supabase.from("listas_precios").select("id, nombre, ajuste, redondeo").eq("comercio_id", a.comercio.id).order("creada_en"),
    paginado((d, h) => supabase.from("lista_precios_items").select("lista_id").eq("comercio_id", a.comercio.id).order("lista_id").order("producto_id").range(d, h)),
    paginado((d, h) => supabase.from("clientes").select("lista_id").eq("comercio_id", a.comercio.id).not("lista_id", "is", null).order("id").range(d, h)),
  ]);
  const contar = (filas: { lista_id: number | null }[] | null) => {
    const m = new Map<number, number>();
    for (const f of filas ?? []) if (f.lista_id) m.set(f.lista_id, (m.get(f.lista_id) ?? 0) + 1);
    return m;
  };
  const nFijos = contar(fijos);
  const nClientes = contar(clientes);

  return (
    <>
      <Encabezado
        titulo="Listas de precios"
        detalle="Precio mayorista, precio para un cliente especial o lo que necesites: cada lista baja o sube tus precios un porcentaje, y si querés le ponés un precio fijo a algún producto. En el mostrador elegís con qué lista cobrar."
      />
      <Listas
        listas={(listas ?? []).map((l) => ({ id: l.id, nombre: l.nombre, ajuste: Number(l.ajuste), redondeo: l.redondeo, fijos: nFijos.get(l.id) ?? 0, clientes: nClientes.get(l.id) ?? 0 }))}
      />
    </>
  );
}
