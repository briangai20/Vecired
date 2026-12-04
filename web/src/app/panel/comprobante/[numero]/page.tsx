import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Bloqueado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { nombreMedio } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonImprimir } from "./imprimir";

export const metadata: Metadata = { title: "Comprobante" };

// Comprobante de una venta del mostrador, para imprimir o guardar en PDF.
// No es factura: lo dice abajo.
export default async function PaginaComprobante({ params, searchParams }: { params: Promise<{ numero: string }>; searchParams: Promise<{ imprimir?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "mostrador")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const [{ numero: numTxt }, { imprimir }] = await Promise.all([params, searchParams]);
  const numero = Number(numTxt);
  if (!Number.isInteger(numero) || numero < 1) notFound();
  const supabase = await supabaseServidor();
  const { data: v } = await supabase
    .from("ventas")
    .select("id, numero, total, medio_pago, creada_en, anulada_en, cliente:clientes(nombre), venta_items(id, nombre, cantidad, precio_unitario)")
    .eq("comercio_id", a.comercio.id)
    .eq("numero", numero)
    .maybeSingle();
  if (!v) notFound();
  const c = a.comercio;
  const fecha = new Date(v.creada_en).toLocaleString("es-AR", {
    timeZone: "America/Argentina/Buenos_Aires",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  const items = [...(v.venta_items ?? [])].sort((x, y) => x.id - y.id);
  const unidades = items.reduce((t, i) => t + i.cantidad, 0);

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonImprimir auto={imprimir === "1"} />
        <Link href="/panel/mostrador" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Volver al mostrador
        </Link>
      </div>

      <article className="caja p-5 text-sm text-marino print:rounded-none print:p-0 print:shadow-none">
        <header className="border-b border-dashed border-marino/30 pb-3 text-center">
          <h1 className="text-lg font-black">{c.nombre}</h1>
          {c.direccion ? <p className="text-xs">{c.direccion}</p> : null}
          {c.whatsapp ? <p className="text-xs">WhatsApp {c.whatsapp}</p> : null}
        </header>

        <div className="flex justify-between border-b border-dashed border-marino/30 py-2 text-xs">
          <span>
            Comprobante N.º <b>{String(v.numero).padStart(5, "0")}</b>
          </span>
          <span>{fecha}</span>
        </div>
        {v.anulada_en ? <p className="mt-2 rounded-lg border-2 border-[#c92a2a] py-1 text-center text-sm font-black tracking-widest text-[#c92a2a]">VENTA ANULADA</p> : null}

        <table className="mt-2 w-full text-xs">
          <thead>
            <tr className="text-left text-marino/60">
              <th className="pb-1 font-normal">Cant.</th>
              <th className="pb-1 font-normal">Producto</th>
              <th className="pb-1 text-right font-normal">Importe</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="align-top">
                <td className="py-0.5 pr-2">{i.cantidad}</td>
                <td className="py-0.5 pr-2">
                  {i.nombre}
                  {i.cantidad > 1 ? <span className="block text-marino/55">{plata(Number(i.precio_unitario))} c/u</span> : null}
                </td>
                <td className="py-0.5 text-right whitespace-nowrap">{plata(Number(i.precio_unitario) * i.cantidad)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-2 border-t border-dashed border-marino/30 pt-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs">
              {unidades} {unidades === 1 ? "unidad" : "unidades"}
            </span>
            <span className="text-lg font-black">Total {plata(Number(v.total))}</span>
          </div>
          <p className="mt-1 text-xs">
            Pago: {nombreMedio(v.medio_pago)}
            {v.cliente ? ` · Cliente: ${v.cliente.nombre}` : ""}
          </p>
        </div>

        <footer className="mt-4 border-t border-dashed border-marino/30 pt-2 text-center text-[11px] text-marino/60">
          <p>¡Gracias por tu compra!</p>
          <p>Comprobante no válido como factura.</p>
        </footer>
      </article>
    </div>
  );
}
