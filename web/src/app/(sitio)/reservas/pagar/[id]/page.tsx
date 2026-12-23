import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { plata, totalReserva } from "@/lib/formato";
import { clavePublicaMP, pagoOnlineListo } from "@/lib/mercadopago/api";
import { usuarioActual } from "@/lib/sesion";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { FormTarjeta } from "./form-tarjeta";

export const metadata: Metadata = { title: "Pagar la reserva" };

export default function PaginaPagar({ params }: PageProps<"/reservas/pagar/[id]">) {
  return (
    <Suspense fallback={<div className="tarjeta h-72 animate-pulse rounded-3xl" />}>
      <Pagar params={params} />
    </Suspense>
  );
}

async function Pagar({ params }: Pick<PageProps<"/reservas/pagar/[id]">, "params">) {
  const id = Number((await params).id);
  const u = await usuarioActual();
  if (!u) redirect(`/ingresar?siguiente=/reservas/pagar/${id}`);
  if (!Number.isInteger(id) || !pagoOnlineListo()) notFound();
  const supabase = await supabaseServidor();
  const campos = "id, pedido, estado, medio_pago, producto_nombre, cantidad, precio_unitario, descuento, retiro, comercio:comercios(nombre)";
  const { data: r } = await supabase.from("reservas").select(campos).eq("id", id).eq("comprador_id", u.id).maybeSingle();
  if (!r) notFound();
  const { data: pedido } = r.pedido ? await supabase.from("reservas").select(campos).eq("pedido", r.pedido).eq("comprador_id", u.id).order("id") : { data: [r] };
  const lista = (pedido ?? []).filter((x) => x.estado === "aceptada" && x.medio_pago === "local");
  if (!lista.length) redirect("/reservas");
  const total = lista.reduce((a, x) => a + (totalReserva(x) ?? 0), 0);

  return (
    <section className="tarjeta mx-auto max-w-lg rounded-3xl p-5">
      <h1 className="text-2xl font-black">Pagar con tarjeta de crédito</h1>
      <p className="mt-1 text-sm text-white/80">
        {r.comercio?.nombre} · retirás {r.retiro}
      </p>
      <ul className="mt-4 space-y-1 text-sm">
        {lista.map((x) => (
          <li key={x.id} className="flex justify-between gap-3">
            <span className="min-w-0 truncate">
              {x.cantidad} × {x.producto_nombre}
            </span>
            <span className="shrink-0">{plata(totalReserva(x))}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 flex items-baseline justify-between border-t border-white/15 pt-3">
        <span className="text-sm">Total</span>
        <span className="text-xl font-black">{plata(total)}</span>
      </p>
      <div className="info mt-4 text-xs">
        <p className="font-semibold">🔒 Tu plata está protegida</p>
        <p className="mt-1">El monto queda reservado en tu tarjeta y se cobra recién cuando retirás y das tu código. Si no retirás o se cancela, no se te cobra.</p>
        <p className="mt-1">
          <b>Dá el código recién cuando tengas el producto en la mano</b>, nunca por mensaje.
        </p>
      </div>
      <FormTarjeta reserva={id} clave={clavePublicaMP()} total={plata(total)} />
      <Link href="/reservas" className="mt-4 block text-center text-sm underline">
        Prefiero pagar en el local
      </Link>
    </section>
  );
}
