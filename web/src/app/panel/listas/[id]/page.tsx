import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { textoAjuste } from "@/lib/panel/listas";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";
import { PreciosLista } from "./precios-lista";

export const metadata: Metadata = { title: "Lista de precios" };

// Una lista: el precio de cada producto en la lista (con la cuenta de la
// lista o un precio fijo) y qué clientes la tienen.
export default async function PaginaLista({ params }: { params: Promise<{ id: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "listas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await supabaseServidor();
  const { data: lista } = await supabase.from("listas_precios").select("id, nombre, ajuste, redondeo").eq("comercio_id", a.comercio.id).eq("id", id).maybeSingle();
  if (!lista) notFound();
  const [{ data: productos }, { data: fijos }, { data: clientes }] = await Promise.all([
    paginado((d, h) => supabase.from("productos").select("id, nombre, marca, medida, color, codigo, precio").eq("comercio_id", a.comercio.id).eq("activo", true).order("nombre").range(d, h)),
    paginado((d, h) => supabase.from("lista_precios_items").select("producto_id, precio").eq("lista_id", id).order("producto_id").range(d, h)),
    paginado((d, h) => supabase.from("clientes").select("id, nombre, lista_id").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)),
  ]);

  return (
    <>
      <Encabezado
        titulo={lista.nombre}
        detalle={`${textoAjuste(Number(lista.ajuste))} que el precio normal. Si a algún producto le querés poner otro precio en esta lista, escribilo en “Precio fijo”.`}
        acciones={
          <Link href="/panel/listas" className="rounded-xl border border-(--t-borde) px-4 py-2 text-sm font-semibold hover:bg-(--t-capa-2)">
            ← Todas las listas
          </Link>
        }
      />
      <PreciosLista
        lista={{ id: lista.id, nombre: lista.nombre, ajuste: Number(lista.ajuste), redondeo: lista.redondeo }}
        productos={(productos ?? []).map((p) => ({
          id: p.id,
          nombre: [p.nombre, p.medida, p.color].filter(Boolean).join(" · "),
          precio: p.precio == null ? null : Number(p.precio),
          texto: [p.nombre, p.marca, p.codigo, p.medida, p.color].filter(Boolean).join(" "),
        }))}
        fijos={Object.fromEntries((fijos ?? []).map((f) => [f.producto_id, Number(f.precio)]))}
        conClientes={usa(a, "clientes")}
        clientes={(clientes ?? []).map((c) => ({ id: c.id, nombre: c.nombre, lista: c.lista_id }))}
      />
    </>
  );
}
