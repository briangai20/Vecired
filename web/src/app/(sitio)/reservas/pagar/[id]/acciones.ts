"use server";

import { redirect } from "next/navigation";
import { pagoOnlineListo } from "@/lib/mercadopago/api";
import { pagarReserva } from "@/lib/mercadopago/reservas";
import { usuarioActual } from "@/lib/sesion";

// Del navegador solo llega la tarjeta ya cifrada por Mercado Pago (un código de
// un solo uso) y su marca. El monto lo pone la base.
export async function pagar(reserva: number, tarjeta: string, marca: string): Promise<{ error?: string }> {
  const u = await usuarioActual();
  if (!u?.email) redirect(`/ingresar?siguiente=/reservas/pagar/${Number(reserva)}`);
  if (!pagoOnlineListo()) return { error: "El pago online todavía no está habilitado." };
  if (!Number.isInteger(reserva) || !/^[A-Za-z0-9_-]{8,128}$/.test(tarjeta) || !/^[a-z0-9_]{2,30}$/.test(marca)) return { error: "Revisá los datos de la tarjeta." };
  const r = await pagarReserva(reserva, { id: u.id, mail: u.email }, { token: tarjeta, marca });
  if (r.error) return r;
  redirect(`/reservas?pagada=${reserva}#reserva-${reserva}`);
}
