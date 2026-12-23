"use server";

import { refresh } from "next/cache";
import { accesoPanel } from "@/lib/panel/acceso";
import { mensajeCodigo } from "@/lib/panel/codigos";
import type { EstadoEncargo } from "@/lib/panel/encargos";
import { limpiarCantidad } from "@/lib/panel/peso";
import { supabaseServidor } from "@/lib/supabase/servidor";
import type { ItemVenta } from "@/app/(sitio)/comerciante/acciones";

// Pedidos para llevar y con envío. Alcanza con poder vender: los controles los
// hace la base (supabase/65_pedidos_y_envios.sql). Cobrarlos es registrar una
// venta (registrarVenta, con el pedido).

export type DatosEncargo = {
  tipo: "retira" | "envio";
  nombre: string;
  telefono: string;
  direccion: string;
  para: string | null; // ISO
  nota: string;
  cliente: number | null;
  lista: number | null;
  medio: string;
  pagaCon: number | null;
  total: number;
};
type Resultado = { error?: string; id?: number; numero?: number };

const SESION = { error: "Tu sesión venció. Volvé a ingresar." };

async function entrar() {
  const r = await accesoPanel();
  if ("falta" in r) return null;
  return { a: r.acceso, supabase: await supabaseServidor() };
}

function motivo(e: { message: string; code?: string }, que: string) {
  const codigo = mensajeCodigo(e.message);
  if (codigo) return codigo;
  if (e.code === "P0001") return `${e.message}.`;
  console.error(`[pedidos: ${que}]`, e.code, e.message);
  return `No pudimos ${que}. Probá de nuevo en un rato.`;
}

export async function guardarEncargo(comercioId: number, id: number | null, d: DatosEncargo, items: ItemVenta[]): Promise<Resultado> {
  const s = await entrar();
  if (!s) return SESION;
  if (s.a.comercio.id !== comercioId) return { error: "Cambiaste de local en otra pestaña. Recargá la página." };
  if (!items.length) return { error: "Sumá al menos un producto al pedido." };
  if (d.para && Number.isNaN(new Date(d.para).getTime())) return { error: "Revisá la fecha y la hora del pedido." };
  const { data, error } = await s.supabase.rpc("guardar_encargo", {
    p_comercio: comercioId,
    p_id: id,
    p_datos: {
      tipo: d.tipo,
      nombre: d.nombre,
      telefono: d.telefono,
      direccion: d.direccion,
      para: d.para,
      nota: d.nota,
      cliente: d.cliente,
      lista: d.lista,
      medio: d.medio,
      paga_con: d.pagaCon && d.pagaCon > 0 ? d.pagaCon : null,
      total: Math.round(d.total * 100) / 100,
    },
    p_items: items.map((i) => ({
      ...(i.producto ? { producto: i.producto } : { nombre: (i.nombre ?? "").slice(0, 200) || "Varios" }),
      cantidad: limpiarCantidad(i.cantidad, 9999),
      precio: i.precio == null || !Number.isFinite(i.precio) ? null : Math.max(0, i.precio),
    })),
  });
  if (error) return { error: motivo(error, "guardar el pedido") };
  refresh();
  return { id: data?.[0]?.id, numero: data?.[0]?.numero };
}

export async function moverEncargo(id: number, estado: EstadoEncargo, repartidor?: string): Promise<{ error?: string }> {
  const s = await entrar();
  if (!s) return SESION;
  const { error } = await s.supabase.rpc("mover_encargo", { p_id: id, p_estado: estado, p_repartidor: repartidor?.trim() || null });
  if (error) return { error: motivo(error, "cambiar el pedido") };
  refresh();
  return {};
}
