import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SeccionProductos } from "@/app/(sitio)/comerciante/seccion-productos";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";

export const metadata: Metadata = { title: "Productos y stock" };

export default async function PaginaProductos({ searchParams }: { searchParams: Promise<{ error?: string; nuevo?: string; codigo?: string; nombre?: string; marca?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "productos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error, nuevo, codigo, nombre, marca } = await searchParams;
  // Desde el mostrador, con un código de barras que no estaba cargado.
  const corto = (t: string | undefined, max: number) => (typeof t === "string" ? t.trim().slice(0, max) : "") || undefined;
  const inicial = codigo ? { codigo: corto(codigo, 60), nombre: corto(nombre, 120), marca: corto(marca, 60) } : undefined;
  return (
    <>
      <Encabezado
        titulo="Productos y stock"
        detalle="Cargá tus productos (a mano, desde Excel o con fotos) y mantené el stock al día."
        acciones={
          <>
            <Link href="/panel/productos/precios" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
              Subir precios
            </Link>
            <Link href="/panel/productos/etiquetas" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
              Etiquetas de precios
            </Link>
            <Link href="/panel/productos/lista" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
              Lista por WhatsApp
            </Link>
            <Link href="/panel/historial" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
              Ver historial de stock
            </Link>
          </>
        }
      />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="caja p-4 sm:p-6">
        <SeccionProductos comercio={a.comercio} usuarioId={a.usuario.id} conTitulo={false} conHistorial={false} nuevo={nuevo === "1" || !!inicial} inicial={inicial} conPeso={usa(a, "peso")} />
      </div>
    </>
  );
}
