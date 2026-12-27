"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { devolverParte } from "@/lib/mercadopago/cobros";
import { plataExacta } from "@/lib/formato";
import { accesoPanel, puede, usa } from "@/lib/panel/acceso";
import { mensajeCodigo } from "@/lib/panel/codigos";
import { claveNueva, huella } from "@/lib/panel/contador-acceso";
import { limpiarFactura, type DatosFactura } from "@/lib/panel/factura";
import { correrMes, esMes } from "@/lib/panel/ganancia-mes";
import type { Medio, Momento, RolTarea } from "@/lib/panel/gestion";
import { DIAS_PEDIDO } from "@/lib/panel/pedidos";
import { limpiarCantidad, redondear3, sumarCantidades } from "@/lib/panel/peso";
import type { Permiso } from "@/lib/panel/secciones";
import { SITIO } from "@/lib/sitio";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { todas } from "@/lib/supabase/todas";
import type { TablesInsert } from "@/lib/supabase/tipos";

// Acciones de la gestión del comercio: proveedores, compras, reponer,
// clientes y fiado, caja y tareas. Además de controlar acá el permiso, la base
// lo vuelve a controlar con sus reglas (supabase/32_gestion_completa.sql).

export type Resultado = { error?: string; ok?: string; id?: number };

async function con(permiso: Permiso) {
  const r = await accesoPanel();
  if ("falta" in r) throw new Error("Tu sesión venció. Volvé a ingresar.");
  if (!puede(r.acceso, permiso)) throw new Error("No tenés permiso para hacer esto. Pedíselo al dueño del comercio.");
  return { a: r.acceso, supabase: await supabaseServidor() };
}

function motivo(e: { message: string; code?: string }, que: string) {
  console.error(`[gestión: ${que}]`, e.code, e.message);
  const codigo = mensajeCodigo(e.message);
  if (codigo) return codigo;
  if (e.code === "P0001") return e.message;
  if (e.code === "42501" || e.message.includes("row-level security")) return `No tenés permiso para ${que}.`;
  if (e.code === "23514") return `Algún dato de ${que} no es válido. Revisalo.`;
  return `No pudimos ${que}. Probá de nuevo en un rato.`;
}

const txt = (d: FormData, k: string, max = 200) => String(d.get(k) ?? "").trim().slice(0, max);
const opc = (d: FormData, k: string, max = 200) => txt(d, k, max) || null;
function num(d: FormData, k: string) {
  const v = txt(d, k).replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}
const MEDIOS_OK: Medio[] = ["efectivo", "transferencia", "debito", "credito", "qr", "otro"];
const medio = (d: FormData): Medio => (MEDIOS_OK.includes(d.get("medio") as Medio) ? (d.get("medio") as Medio) : "efectivo");
const dias = (d: FormData) => [...new Set(d.getAll("dias").map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))];

// ---------------------------------------------------------------------
// Precios
// ---------------------------------------------------------------------
// Cambia el precio de muchos productos de una vez (lo calcula la pantalla de
// "Subir precios", que muestra antes cómo queda). Devuelve los precios de antes
// para poder deshacerlo. Los que terminan con el mismo precio van juntos en una
// sola consulta.
export async function cambiarPrecios(cambios: { id: number; precio: number }[]): Promise<Resultado & { antes?: { id: number; precio: number }[] }> {
  const { a, supabase } = await con("productos");
  const lista = [...new Map(cambios.filter((c) => Number.isInteger(c.id) && c.id > 0 && Number.isFinite(c.precio) && c.precio >= 0 && c.precio <= 100_000_000).map((c) => [c.id, Math.round(c.precio)])).entries()].slice(0, 5000);
  if (!lista.length) return { error: "No hay productos para cambiar." };
  const ids = lista.map(([id]) => id);
  const actuales: { id: number; precio: number | null }[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("productos").select("id, precio").eq("comercio_id", a.comercio.id).in("id", ids.slice(i, i + 200));
    if (error) return { error: motivo(error, "leer los precios") };
    actuales.push(...(data ?? []));
  }
  const antes = new Map(actuales.map((p) => [p.id, p.precio]));
  const porPrecio = new Map<number, number[]>();
  for (const [id, precio] of lista) if (antes.get(id) != null && antes.get(id) !== precio) porPrecio.set(precio, [...(porPrecio.get(precio) ?? []), id]);
  const tandas = [...porPrecio].flatMap(([precio, ps]) => Array.from({ length: Math.ceil(ps.length / 200) }, (_, i) => ({ precio, ids: ps.slice(i * 200, i * 200 + 200) })));
  let cambiados = 0;
  const hechos: number[] = [];
  const deAntes = () => hechos.map((id) => ({ id, precio: antes.get(id) ?? 0 }));
  for (let i = 0; i < tandas.length; i += 8) {
    const res = await Promise.all(tandas.slice(i, i + 8).map((t) => supabase.from("productos").update({ precio: t.precio }).eq("comercio_id", a.comercio.id).in("id", t.ids).select("id")));
    for (const r of res) {
      for (const p of r.data ?? []) hechos.push(p.id);
      cambiados += r.data?.length ?? 0;
    }
    const fallo = res.find((r) => r.error)?.error;
    if (fallo) {
      refresh();
      return { error: `${motivo(fallo, "cambiar los precios")}${cambiados ? ` Se llegaron a cambiar ${cambiados}.` : ""}`, antes: deAntes() };
    }
  }
  refresh();
  return { ok: cambiados ? `Listo: cambiaste el precio de ${cambiados} ${cambiados === 1 ? "producto" : "productos"}.` : "No había precios para cambiar.", antes: deAntes() };
}

// ---------------------------------------------------------------------
// Proveedores
// ---------------------------------------------------------------------
export async function guardarProveedor(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const nombre = txt(d, "nombre", 80);
  if (!nombre) return { error: "Poné el nombre del proveedor." };
  const datos = {
    nombre,
    contacto: opc(d, "contacto", 60),
    whatsapp: opc(d, "whatsapp", 30),
    dias: dias(d),
    nota: opc(d, "nota", 200),
    razon_social: opc(d, "razon_social", 120),
    cuit: opc(d, "cuit", 20),
    email: opc(d, "email", 120),
    direccion: opc(d, "direccion", 160),
  };
  const id = Number(d.get("id")) || null;
  const { error } = id
    ? await supabase.from("proveedores").update(datos).eq("id", id).eq("comercio_id", a.comercio.id)
    : await supabase.from("proveedores").insert({ ...datos, comercio_id: a.comercio.id });
  if (error) return { error: motivo(error, "guardar el proveedor") };
  refresh();
  return { ok: id ? "Proveedor guardado." : `Listo: sumaste a ${nombre}.` };
}

export async function borrarProveedor(d: FormData) {
  const { a, supabase } = await con("productos");
  const { error } = await supabase.from("proveedores").delete().eq("id", Number(d.get("id"))).eq("comercio_id", a.comercio.id);
  if (error) throw new Error(motivo(error, "borrar el proveedor"));
  // Desde la ficha del proveedor se vuelve a la lista.
  if (d.get("volver")) redirect("/panel/compras");
  refresh();
}

// ---------------------------------------------------------------------
// Compras: lo que trajo el proveedor suma al stock
// ---------------------------------------------------------------------
export type ItemCompra = { producto: number; cantidad: number; unidad?: string; costo: number; vence?: string | null };
export async function registrarCompra(proveedor: number | null, remito: string, items: ItemCompra[], factura: Partial<DatosFactura> = {}): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  if (!items.length) return { error: "Sumá al menos un producto." };
  const limpios = items.map((i) => ({
    producto: Math.round(i.producto),
    cantidad: limpiarCantidad(i.cantidad, 99999),
    costo: Number.isFinite(i.costo) ? Math.max(0, i.costo) : 0,
    // Fecha de vencimiento de esa tanda (opcional): queda en Vencimientos.
    vence: i.vence && /^\d{4}-\d{2}-\d{2}$/.test(i.vence) ? i.vence : null,
  }));
  const { error } = await supabase.rpc("registrar_compra", { p_comercio: a.comercio.id, p_proveedor: proveedor, p_remito: remito.slice(0, 40), p_items: limpios, p_factura: limpiarFactura(factura) });
  if (error) return { error: motivo(error, "registrar la compra") };
  refresh();
  const conFecha = limpios.filter((i) => i.vence).length;
  return {
    ok: `Compra registrada: sumaste ${sumarCantidades(items)} al stock. La web ya muestra el stock nuevo.${conFecha ? ` Anotamos ${conFecha === 1 ? "1 vencimiento" : `${conFecha} vencimientos`}.` : ""}`,
  };
}

// Corregir o completar la factura de una compra ya cargada.
export async function guardarFactura(compra: number, remito: string, factura: Partial<DatosFactura>): Promise<Resultado> {
  const { supabase } = await con("productos");
  const { error } = await supabase.rpc("guardar_factura_compra", { p_compra: compra, p_remito: String(remito ?? "").slice(0, 40), p_factura: limpiarFactura(factura) });
  if (error) return { error: motivo(error, "guardar la factura") };
  refresh();
  return { ok: "Factura guardada." };
}

// ---------------------------------------------------------------------
// Acceso del contador a su carpeta (supabase/84_carpeta_del_contador.sql)
// ---------------------------------------------------------------------

// Devuelve el enlace una sola vez: en la base queda solo su huella.
export async function darAccesoContador(nombre: string): Promise<Resultado & { enlace?: string }> {
  const { a, supabase } = await con("plan");
  const clave = claveNueva();
  const { error } = await supabase.rpc("dar_acceso_contador", { p_comercio: a.comercio.id, p_nombre: String(nombre ?? "").slice(0, 60), p_hash: huella(clave) });
  if (error) return { error: motivo(error, "crear el enlace") };
  refresh();
  return { enlace: `${process.env.NODE_ENV === "production" ? SITIO : "http://localhost:3000"}/contador/${clave}` };
}

export async function sacarAccesoContador(id: number): Promise<Resultado> {
  const { supabase } = await con("plan");
  if (!esId(id)) return { error: "No encontramos ese acceso." };
  const { error } = await supabase.rpc("sacar_acceso_contador", { p_id: id });
  if (error) return { error: motivo(error, "sacar el acceso") };
  refresh();
  return { ok: "Acceso sacado." };
}

// ---------------------------------------------------------------------
// Cuánto gané este mes (supabase/83_cuanto_gane.sql)
// ---------------------------------------------------------------------

const montoOk = (n: number) => Number.isFinite(n) && n > 0 && n < 1e10;

export async function sumarGastoMes(d: { mes: string; concepto: string; monto: number }): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  const concepto = String(d.concepto ?? "").trim().slice(0, 60);
  if (!esMes(d.mes)) return { error: "Ese mes no es válido." };
  if (!concepto) return { error: "Poné qué gasto fue." };
  if (!montoOk(d.monto)) return { error: "Poné cuánto fue." };
  const { error } = await supabase.from("gastos_mes").insert({ comercio_id: a.comercio.id, mes: `${d.mes}-01`, concepto, monto: d.monto, autor_id: a.usuario.id });
  if (error) return { error: motivo(error, "anotar el gasto") };
  refresh();
  return { ok: "Gasto anotado." };
}

export async function cambiarGastoMes(id: number, monto: number): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  if (!esId(id) || !montoOk(monto)) return { error: "Poné cuánto fue." };
  const { error } = await supabase.from("gastos_mes").update({ monto }).eq("id", id).eq("comercio_id", a.comercio.id);
  if (error) return { error: motivo(error, "cambiar el gasto") };
  refresh();
  return { ok: "Gasto cambiado." };
}

export async function borrarGastoMes(id: number): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  if (!esId(id)) return { error: "No encontramos ese gasto." };
  const { error } = await supabase.from("gastos_mes").delete().eq("id", id).eq("comercio_id", a.comercio.id);
  if (error) return { error: motivo(error, "borrar el gasto") };
  refresh();
  return { ok: "Gasto borrado." };
}

// Los del mes anterior que todavía no están en este, con el mismo monto.
export async function copiarGastosMes(mes: string): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  if (!esMes(mes)) return { error: "Ese mes no es válido." };
  const antes = `${correrMes(mes, -1)}-01`;
  const { data, error } = await supabase.from("gastos_mes").select("mes, concepto, monto").eq("comercio_id", a.comercio.id).in("mes", [antes, `${mes}-01`]).order("id");
  if (error) return { error: motivo(error, "copiar los gastos") };
  const ya = new Set(data.filter((g) => g.mes !== antes).map((g) => g.concepto.trim().toLowerCase()));
  const nuevos = data.filter((g) => g.mes === antes && !ya.has(g.concepto.trim().toLowerCase()));
  if (!nuevos.length) return { error: "Ya están todos los del mes anterior." };
  const { error: e2 } = await supabase.from("gastos_mes").insert(nuevos.map((g) => ({ comercio_id: a.comercio.id, mes: `${mes}-01`, concepto: g.concepto, monto: Number(g.monto), autor_id: a.usuario.id })));
  if (e2) return { error: motivo(e2, "copiar los gastos") };
  refresh();
  return { ok: "Gastos copiados." };
}

// Un gasto de la caja que fue para comprar mercadería no se resta de la ganancia.
export async function marcarMercaderia(ids: number[], es: boolean): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  const validos = ids.filter(esId).slice(0, 500);
  if (!validos.length) return { error: "No encontramos ese gasto." };
  const { error } = await supabase.from("caja_movimientos").update({ es_mercaderia: es === true }).in("id", validos).eq("comercio_id", a.comercio.id).eq("tipo", "gasto");
  if (error) return { error: motivo(error, "cambiar el gasto") };
  refresh();
  return { ok: "Listo." };
}

// ---------------------------------------------------------------------
// Cuánto les debo a mis proveedores (supabase/82_deudas_con_proveedores.sql)
// ---------------------------------------------------------------------

export async function pagarProveedor(d: { proveedor: number | null; monto: number; medio: string; caja: boolean; compra?: number; deuda?: number; nota: string }): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  if (!(d.monto > 0)) return { error: "Poné cuánto pagaste." };
  const { data, error } = await supabase.rpc("pagar_proveedor", {
    p_comercio: a.comercio.id,
    p_proveedor: d.proveedor,
    p_monto: d.monto,
    p_medio: String(d.medio),
    p_caja: d.caja === true,
    p_compra: d.compra ?? null,
    p_deuda: d.deuda ?? null,
    p_nota: String(d.nota ?? "").slice(0, 120),
  });
  if (error) return { error: motivo(error, "anotar el pago") };
  refresh();
  return { ok: `Pago anotado${d.caja ? ", también en la caja" : ""}. ${Number(data) > 0 ? `Le seguís debiendo ${plataExacta(Number(data))}.` : "Ya no le debés nada."}` };
}

export async function anotarDeudaProveedor(d: { proveedor: number; monto: number; vence: string; nota: string }): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  if (!esId(d.proveedor)) return { error: "Elegí el proveedor." };
  if (!(d.monto > 0)) return { error: "Poné cuánto debés." };
  const { error } = await supabase.rpc("anotar_deuda_proveedor", {
    p_comercio: a.comercio.id,
    p_proveedor: d.proveedor,
    p_monto: d.monto,
    p_vence: /^\d{4}-\d{2}-\d{2}$/.test(d.vence) ? d.vence : null,
    p_nota: String(d.nota ?? "").slice(0, 120),
  });
  if (error) return { error: motivo(error, "anotar la deuda") };
  refresh();
  return { ok: "Deuda anotada." };
}

export async function borrarDeProveedor(id: number): Promise<Resultado> {
  const { supabase } = await con("productos");
  if (!esId(id)) return { error: "No encontramos lo que querés borrar." };
  const { data, error } = await supabase.rpc("borrar_de_proveedor", { p_id: id });
  if (error) return { error: motivo(error, "borrarlo") };
  refresh();
  return { ok: data ? "Borrado. El gasto queda en la caja, porque esa caja ya se cerró." : "Borrado." };
}

// ---------------------------------------------------------------------
// Reponer: stock mínimo y proveedor de cada producto
// ---------------------------------------------------------------------

// Suma un proveedor con solo el nombre (el resto se completa después en Compras).
// Si ya hay uno con ese nombre, devuelve ese.
export async function proveedorRapido(nombre: string): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const limpio = nombre.trim().replace(/\s+/g, " ").slice(0, 80);
  if (!limpio) return { error: "Escribí el nombre del proveedor." };
  const { data: hay } = await supabase.from("proveedores").select("id, nombre").eq("comercio_id", a.comercio.id).ilike("nombre", limpio.replace(/[\\%_]/g, (c) => `\\${c}`));
  if (hay?.length) return { id: hay[0].id, ok: hay[0].nombre };
  const { data, error } = await supabase.from("proveedores").insert({ comercio_id: a.comercio.id, nombre: limpio }).select("id").single();
  if (error) return { error: motivo(error, "sumar el proveedor") };
  return { id: data.id, ok: limpio };
}

// Pone el mismo mínimo a todos los productos con cantidad exacta: solo a los
// que no tienen ("sin") o a todos, aunque ya tengan otro ("todos").
export async function minimoParaTodos(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const n = num(d, "minimo");
  if (n == null || Number.isNaN(n) || n < 0) return { error: "Poné un número." };
  const minimo = Math.min(99999, Math.round(n));
  const todos = d.get("a") === "todos";
  let consulta = supabase.from("productos").update({ stock_minimo: minimo }, { count: "exact" }).eq("comercio_id", a.comercio.id).eq("modo", "exacto");
  if (!todos) consulta = consulta.is("stock_minimo", null);
  const { error, count } = await consulta;
  if (error) return { error: motivo(error, "guardar los mínimos") };
  refresh();
  return { ok: `Listo: ${count ?? 0} ${count === 1 ? "producto quedó" : "productos quedaron"} con mínimo ${minimo}.` };
}

// "Guardar cambios" de la lista de mínimos y proveedores: todo junto, recién
// cuando el comerciante lo confirma.
export async function guardarCambiosReponer(cambios: { id: number; minimo?: number | null; maximo?: number | null; proveedor?: number | null }[]): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const lista = (Array.isArray(cambios) ? cambios : []).filter((c) => Number.isInteger(c?.id) && c.id > 0).slice(0, 3000);
  if (!lista.length) return { error: "No hay cambios para guardar." };
  const provs = [...new Set(lista.map((c) => c.proveedor).filter((p): p is number => typeof p === "number"))];
  if (provs.length) {
    const { data } = await supabase.from("proveedores").select("id").eq("comercio_id", a.comercio.id).in("id", provs);
    if ((data ?? []).length !== provs.length) return { error: "Algún proveedor ya no está. Recargá la página." };
  }
  // Se agrupan los cambios iguales para guardarlos de a muchos.
  const grupos = new Map<string, { datos: { stock_minimo?: number | null; stock_maximo?: number | null; proveedor_id?: number | null }; ids: number[] }>();
  for (const c of lista) {
    const datos: { stock_minimo?: number | null; stock_maximo?: number | null; proveedor_id?: number | null } = {};
    if ("minimo" in c) datos.stock_minimo = c.minimo == null || !Number.isFinite(c.minimo) ? null : limpiarCantidad(c.minimo, 99999, 0);
    if ("maximo" in c) datos.stock_maximo = c.maximo == null || !Number.isFinite(c.maximo) ? null : limpiarCantidad(c.maximo, 99999, 0);
    if ("proveedor" in c) datos.proveedor_id = c.proveedor ?? null;
    if (!Object.keys(datos).length) continue;
    const clave = JSON.stringify(datos);
    const g = grupos.get(clave) ?? { datos, ids: [] };
    g.ids.push(c.id);
    grupos.set(clave, g);
  }
  for (const g of grupos.values()) {
    for (let i = 0; i < g.ids.length; i += 500) {
      const { error } = await supabase.from("productos").update(g.datos).in("id", g.ids.slice(i, i + 500)).eq("comercio_id", a.comercio.id);
      if (error) return { error: motivo(error, "guardar los cambios") };
    }
  }
  refresh();
  return { ok: `Listo: guardamos ${lista.length} ${lista.length === 1 ? "cambio" : "cambios"}.` };
}

// "Guardar cambios" de la lista de precios de compra (null = sin precio).
export async function guardarPreciosCompra(cambios: { id: number; precio: number | null }[]): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const lista = (Array.isArray(cambios) ? cambios : []).filter((c) => Number.isInteger(c?.id) && c.id > 0).slice(0, 3000);
  if (lista.some((c) => c.precio != null && (!Number.isFinite(c.precio) || c.precio < 0 || c.precio >= 1e10))) return { error: "Hay un precio que no es válido." };
  const borrar = lista.filter((c) => c.precio == null).map((c) => c.id);
  const poner = lista.filter((c) => c.precio != null).map((c) => ({ producto_id: c.id, comercio_id: a.comercio.id, precio: Math.round(c.precio! * 100) / 100, actualizado_en: new Date().toISOString() }));
  if (borrar.length) {
    const { error } = await supabase.from("precios_compra").delete().in("producto_id", borrar).eq("comercio_id", a.comercio.id);
    if (error) return { error: motivo(error, "borrar los precios") };
  }
  if (poner.length) {
    const { error } = await supabase.from("precios_compra").upsert(poner, { onConflict: "producto_id" });
    if (error) return { error: motivo(error, "guardar los precios") };
  }
  refresh();
  return { ok: `Listo: guardamos ${lista.length} ${lista.length === 1 ? "precio" : "precios"}.` };
}

// ---------------------------------------------------------------------
// Clientes y fiado
// ---------------------------------------------------------------------
export async function guardarCliente(_: Resultado, d: FormData): Promise<Resultado & { id?: number; nombre?: string }> {
  const { a, supabase } = await con("vender");
  const nombre = txt(d, "nombre", 80);
  if (!nombre) return { error: "Poné el nombre del cliente." };
  const limite = num(d, "limite");
  if (Number.isNaN(limite)) return { error: "El límite de cuenta corriente tiene que ser un número." };
  const datos = { nombre, telefono: opc(d, "telefono", 30), documento: opc(d, "documento", 13), limite: limite ? Math.max(0, limite) : null, nota: opc(d, "nota", 200) };
  const id = Number(d.get("id")) || null;
  if (id) {
    const { error } = await supabase.from("clientes").update(datos).eq("id", id).eq("comercio_id", a.comercio.id);
    if (error) return { error: motivo(error, "guardar el cliente") };
    refresh();
    return { ok: "Cliente guardado.", id, nombre };
  }
  const { data, error } = await supabase.from("clientes").insert({ ...datos, comercio_id: a.comercio.id }).select("id").single();
  if (error) return { error: motivo(error, "guardar el cliente") };
  refresh();
  return { ok: `Listo: sumaste a ${nombre}.`, id: data.id, nombre };
}

export async function borrarCliente(d: FormData) {
  const { a, supabase } = await con("productos");
  const id = Number(d.get("id"));
  const { data: s } = await supabase.from("saldos_clientes").select("saldo").eq("cliente_id", id).maybeSingle();
  if (s && Number(s.saldo) !== 0) throw new Error("No se puede borrar un cliente con saldo: primero dejá la cuenta en cero.");
  const { error } = await supabase.from("clientes").delete().eq("id", id).eq("comercio_id", a.comercio.id);
  if (error) throw new Error(motivo(error, "borrar el cliente"));
  refresh();
}

export async function cobrarCliente(_: Resultado, d: FormData): Promise<Resultado> {
  const { supabase } = await con("vender");
  const monto = num(d, "monto");
  if (!monto || Number.isNaN(monto) || monto <= 0) return { error: "Poné cuánto pagó." };
  const { error } = await supabase.rpc("cobrar_cliente", { p_cliente: Number(d.get("cliente")), p_monto: monto, p_medio: medio(d), p_nota: opc(d, "nota", 120) });
  if (error) return { error: motivo(error, "registrar el pago") };
  refresh();
  return { ok: "Pago registrado." };
}

// ---------------------------------------------------------------------
// Caja
// ---------------------------------------------------------------------
export async function movimientoCaja(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  const t = d.get("tipo");
  const tipo = t === "ingreso" ? "ingreso" : t === "retiro" ? "retiro" : t === "absorbido" ? "absorbido" : "gasto";
  const monto = num(d, "monto");
  const concepto = txt(d, "concepto", 120);
  if (!monto || Number.isNaN(monto) || monto <= 0) return { error: "Poné el monto." };
  if (!concepto) return { error: "Contá en pocas palabras qué fue." };
  const { error } = await supabase.from("caja_movimientos").insert({ comercio_id: a.comercio.id, tipo, monto, medio_pago: medio(d), concepto, autor_id: a.usuario.id });
  if (error) return { error: motivo(error, "anotar el movimiento") };
  refresh();
  return { ok: tipo === "ingreso" ? "Ingreso anotado." : tipo === "retiro" ? "Retiro anotado." : tipo === "absorbido" ? "Anotado lo que absorbió el comercio." : "Gasto anotado." };
}

export async function borrarMovimientoCaja(d: FormData) {
  const { a, supabase } = await con("numeros");
  const { error } = await supabase.from("caja_movimientos").delete().eq("id", Number(d.get("id"))).eq("comercio_id", a.comercio.id);
  // Si pide código, la pantalla lo pide y avisa que se vuelva a tocar.
  if (error) redirect(`/panel/caja?error=${encodeURIComponent(motivo(error, "borrar el movimiento"))}`);
  refresh();
}

export async function cerrarCaja(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("numeros");
  if (usa(a, "turnos")) {
    const { data: abierto } = await supabase.from("turnos_caja").select("cajero").eq("comercio_id", a.comercio.id).is("cerrado_en", null).maybeSingle();
    if (abierto) return { error: `Está abierto el turno de ${abierto.cajero}: cerralo desde el turno.` };
  }
  const contado = num(d, "contado");
  if (contado == null || Number.isNaN(contado) || contado < 0) return { error: "Poné cuánto efectivo contaste." };
  const fondo = Math.max(0, num(d, "fondo") || 0);
  const deja = Math.max(0, num(d, "deja") || 0);
  let esperado = Number(d.get("esperado")) || 0;
  let detalle: Record<string, unknown> = {};
  try {
    detalle = JSON.parse(String(d.get("detalle") ?? "{}"));
  } catch {}
  // Reajuste al cerrar: plata que el comercio absorbió (por ejemplo, vuelto
  // que no tenía) y no se anotó en la venta. Queda como movimiento de la caja.
  const reajuste = num(d, "reajuste");
  if (reajuste != null && (Number.isNaN(reajuste) || reajuste < 0)) return { error: "El reajuste tiene que ser un número." };
  // El reajuste queda anotado con la hora de ahora: en el cierre de un día anterior caería en el turno siguiente.
  if (reajuste && d.get("hasta")) return { error: "Al cerrar un día anterior no se puede anotar un reajuste: ponelo en la nota." };
  if (reajuste) {
    const { error: e } = await supabase.from("caja_movimientos").insert({
      comercio_id: a.comercio.id,
      tipo: "absorbido",
      monto: reajuste,
      medio_pago: "efectivo",
      concepto: `Reajuste al cerrar: ${txt(d, "motivo_reajuste", 90) || "absorbido por falta de cambio"}`,
      autor_id: a.usuario.id,
    });
    if (e) return { error: motivo(e, "anotar el reajuste") };
    esperado -= reajuste;
    detalle = { ...detalle, absorbido: (Number(detalle.absorbido) || 0) + reajuste };
  }
  // Cerrar un día que quedó sin cerrar: hasta el fin de ese día, que tiene que
  // ser después del último cierre y antes de ahora.
  let hasta: string | undefined;
  if (d.get("hasta")) {
    const h = new Date(String(d.get("hasta")));
    const { data: ultimo } = await supabase.from("caja_cierres").select("hasta").eq("comercio_id", a.comercio.id).order("hasta", { ascending: false }).limit(1).maybeSingle();
    if (Number.isNaN(h.getTime()) || h.getTime() >= Date.now() || (ultimo && h <= new Date(ultimo.hasta))) return { error: "Ese día ya no se puede cerrar. Actualizá la página." };
    hasta = h.toISOString();
  }
  const { data: cierre, error } = await supabase
    .from("caja_cierres")
    .insert({
    comercio_id: a.comercio.id,
    desde: String(d.get("desde")),
    ...(hasta ? { hasta } : {}),
    total_ventas: Number(d.get("total")) || 0,
    fondo_inicial: fondo,
    efectivo_esperado: esperado,
    efectivo_contado: contado,
    deja_en_caja: deja,
    detalle: detalle as never,
      nota: opc(d, "nota", 200),
      autor_id: a.usuario.id,
    })
    .select("id")
    .single();
  if (error) return { error: motivo(error, "guardar el cierre") };
  refresh();
  const dif = contado - esperado;
  return {
    id: cierre.id,
    ok: dif === 0 ? "Caja cerrada: cerró justo." : dif > 0 ? `Caja cerrada. Sobraron ${dif.toLocaleString("es-AR")}.` : `Caja cerrada. Faltaron ${(-dif).toLocaleString("es-AR")}.`,
  };
}

// ---------------------------------------------------------------------
// Tareas del día
// ---------------------------------------------------------------------
const MOMENTOS_OK: Momento[] = ["abrir", "dia", "cerrar"];
const ROLES_OK: RolTarea[] = ["dueno", "encargado", "empleado"];

export async function guardarTarea(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const texto = txt(d, "texto", 90);
  if (!texto) return { error: "Escribí qué hay que hacer." };
  const porMes = d.get("frecuencia") === "mes";
  const ds = dias(d);
  if (!porMes && !ds.length) return { error: "Elegí al menos un día." };
  const diaMes = Math.min(31, Math.max(1, Math.round(num(d, "dia_mes") || 1)));
  const momento = MOMENTOS_OK.includes(d.get("momento") as Momento) ? (d.get("momento") as Momento) : "dia";
  const rol = ROLES_OK.includes(d.get("rol") as RolTarea) ? (d.get("rol") as RolTarea) : null;
  const datos = { texto, momento, rol, dias: porMes ? null : ds, dia_mes: porMes ? diaMes : null };
  const id = Number(d.get("id")) || null;
  const { error } = id
    ? await supabase.from("tareas").update(datos).eq("id", id).eq("comercio_id", a.comercio.id)
    : await supabase.from("tareas").insert({ ...datos, comercio_id: a.comercio.id });
  if (error) return { error: motivo(error, "guardar la tarea") };
  refresh();
  return { ok: id ? "Tarea cambiada." : "Tarea guardada." };
}

export async function borrarTarea(d: FormData) {
  const { a, supabase } = await con("productos");
  const { error } = await supabase.from("tareas").delete().eq("id", Number(d.get("id"))).eq("comercio_id", a.comercio.id);
  if (error) throw new Error(motivo(error, "borrar la tarea"));
  refresh();
}

export async function sumarSugeridas(tareas: { texto: string; momento: Momento; dias?: number[]; dia_mes?: number; rol?: RolTarea }[]): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const filas = tareas.slice(0, 40).map((t) => ({
    comercio_id: a.comercio.id,
    texto: t.texto.slice(0, 90),
    momento: MOMENTOS_OK.includes(t.momento) ? t.momento : ("dia" as Momento),
    dias: t.dia_mes ? null : (t.dias ?? []).filter((x) => x >= 0 && x <= 6),
    dia_mes: t.dia_mes ?? null,
    rol: t.rol && ROLES_OK.includes(t.rol) ? t.rol : null,
  }));
  if (!filas.length) return { error: "Elegí al menos una." };
  const { error } = await supabase.from("tareas").insert(filas);
  if (error) return { error: motivo(error, "sumar las tareas") };
  refresh();
  return { ok: `Sumaste ${filas.length} ${filas.length === 1 ? "tarea" : "tareas"}.` };
}

export async function tildarTarea(tarea: number, dia: string, hecha: boolean): Promise<Resultado> {
  const { a, supabase } = await con("vender");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dia)) return { error: "Fecha no válida." };
  const { error } = hecha
    ? await supabase.from("tareas_hechas").upsert(
        { comercio_id: a.comercio.id, tarea_id: tarea, dia, hecha_por: a.usuario.id, quien: a.usuario.nombre.split(" ")[0] || null },
        { onConflict: "tarea_id,dia", ignoreDuplicates: true },
      )
    : await supabase.from("tareas_hechas").delete().eq("tarea_id", tarea).eq("dia", dia).eq("comercio_id", a.comercio.id);
  if (error) return { error: motivo(error, "anotar la tarea") };
  refresh();
  return {};
}

// ---------------------------------------------------------------------
// Devoluciones (supabase/35_devoluciones.sql)

export type ItemDevolucion = { item: number; cantidad: number; stock: boolean };

// Devuelve productos de una venta del mostrador: la base controla que no se
// devuelva más de lo vendido, suma al stock lo que vuelve sano y, si va a la
// cuenta del cliente, baja lo que debe.
export async function devolverVenta(d: { venta: number; items: ItemDevolucion[]; medio: string; motivo: string }): Promise<Resultado> {
  const { supabase } = await con("vender");
  const items = d.items
    .filter((i) => Number.isInteger(i.item) && Number.isFinite(i.cantidad) && i.cantidad > 0 && i.cantidad <= 9999)
    .slice(0, 200)
    .map((i) => ({ item: i.item, cantidad: limpiarCantidad(i.cantidad, 9999), stock: !!i.stock }));
  if (!Number.isInteger(d.venta) || !items.length) return { error: "Elegí qué productos te devuelven." };
  const { data, error } = await supabase.rpc("devolver_venta", { p_venta: d.venta, p_items: items, p_medio: d.medio, p_motivo: d.motivo.trim().slice(0, 200) || null });
  if (error) return { error: motivo(error, "registrar la devolución") };
  const total = Number(data?.[0]?.total ?? 0);
  // Se cobró con Mercado Pago y vuelve por el mismo medio: se devuelve ahí.
  const idDev = data?.[0]?.devolucion_id;
  const { data: dev } = idDev ? await supabase.from("devoluciones").select("mp_estado, mp_monto").eq("id", idDev).maybeSingle() : { data: null };
  if (idDev && dev?.mp_estado === "pendiente") {
    const hecha = await devolverParte(idDev);
    refresh();
    return hecha
      ? { ok: `Listo: Mercado Pago le devolvió ${plataExacta(Number(dev.mp_monto))} al cliente.` }
      : { error: "La devolución quedó anotada, pero Mercado Pago no pudo devolver la plata. Podés reintentar desde Venta de mostrador, arriba de todo." };
  }
  refresh();
  return { ok: total ? `Listo: anotamos la devolución de ${plataExacta(total)}.` : "Listo: anotamos la devolución." };
}

// Cambio de un producto por otro (supabase/80_cambio_de_producto.sql): en un
// solo paso se devuelve lo que trae y se registra lo que se lleva.
export type ProductoCambio = { id: number; nombre: string; precio: number | null; stock: number | null; unidad: string; exacto: boolean; codigo: string | null; detalle: string; texto: string };

export async function productosParaCambio(): Promise<ProductoCambio[]> {
  const { a, supabase } = await con("vender");
  const productos = await todas((d, h) =>
    supabase.from("productos").select("id, nombre, precio, stock, unidad, modo, codigo, marca, grupo, medida, material, color").eq("comercio_id", a.comercio.id).eq("activo", true).order("nombre").order("id").range(d, h),
  );
  return productos.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    precio: p.precio == null ? null : Number(p.precio),
    stock: p.stock,
    unidad: p.unidad,
    exacto: p.modo === "exacto",
    codigo: p.codigo,
    detalle: [p.marca, p.medida, p.color].filter(Boolean).join(" · "),
    texto: [p.nombre, p.marca, p.codigo, p.grupo, p.medida, p.material, p.color].filter(Boolean).join(" "),
  }));
}

export async function cambiarProductos(d: { venta: number; items: ItemDevolucion[]; nuevos: { producto: number; cantidad: number; precio: number }[]; medio: string; motivo: string }): Promise<{ error?: string; numero?: number }> {
  const { a, supabase } = await con("vender");
  if (!usa(a, "cambios")) return { error: "Los cambios están apagados en Mi gestión." };
  const vale = (n: number) => Number.isFinite(n) && n > 0 && n <= 9999;
  const items = d.items
    .filter((i) => Number.isInteger(i.item) && vale(i.cantidad))
    .slice(0, 200)
    .map((i) => ({ item: i.item, cantidad: limpiarCantidad(i.cantidad, 9999), stock: !!i.stock }));
  const nuevos = d.nuevos
    .filter((n) => Number.isInteger(n.producto) && vale(n.cantidad) && Number.isFinite(n.precio) && n.precio >= 0)
    .slice(0, 200)
    .map((n) => ({ producto: n.producto, cantidad: limpiarCantidad(n.cantidad, 9999), precio: Math.round(n.precio * 100) / 100 }));
  if (!Number.isInteger(d.venta) || !items.length) return { error: "Elegí qué productos trae." };
  if (!nuevos.length || nuevos.length !== d.nuevos.length) return { error: "Revisá la cantidad y el precio de lo que se lleva." };
  const { data, error } = await supabase.rpc("cambiar_productos", { p_venta: d.venta, p_items: items, p_nuevos: nuevos, p_medio: d.medio, p_motivo: d.motivo.trim().slice(0, 150) || null });
  if (error) return { error: motivo(error, "registrar el cambio") };
  refresh();
  return { numero: data?.[0]?.numero };
}

// ---------------------------------------------------------------------
// Vencimientos (supabase/36_vencimientos.sql)

export async function agregarVencimiento(_: Resultado, d: FormData): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const producto = Number(d.get("producto"));
  const vence = txt(d, "vence", 10);
  const cantidad = num(d, "cantidad");
  if (!Number.isInteger(producto) || producto < 1) return { error: "Elegí el producto." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(vence)) return { error: "Poné la fecha de vencimiento." };
  if (cantidad != null && (Number.isNaN(cantidad) || cantidad <= 0 || cantidad > 99999)) return { error: "La cantidad tiene que ser un número mayor a cero, o dejala vacía." };
  const { data, error } = await supabase
    .from("vencimientos")
    .insert({
    comercio_id: a.comercio.id,
    producto_id: producto,
    vence,
    cantidad: cantidad == null ? null : limpiarCantidad(cantidad, 99999),
    nota: opc(d, "nota", 120),
    })
    .select("id")
    .single();
  if (error) return { error: motivo(error, "anotar el vencimiento") };
  refresh();
  return { ok: "Vencimiento anotado.", id: data.id };
}

// La tanda ya no está. Con "tirar", además baja el stock (motivo "vencido").
export async function retirarVencimiento(d: FormData) {
  const { supabase } = await con("productos");
  const tirar = d.get("tirar") === "1";
  const cantidad = num(d, "cantidad");
  const { error } = await supabase.rpc("retirar_vencimiento", {
    p_id: Number(d.get("id")),
    p_tirar: tirar,
    p_cantidad: tirar && cantidad != null && !Number.isNaN(cantidad) ? limpiarCantidad(cantidad, 99999) : null,
  });
  if (error) throw new Error(motivo(error, "marcar el vencimiento"));
  refresh();
}

// Para cuando se cargó mal.
export async function borrarVencimiento(d: FormData) {
  const { a, supabase } = await con("productos");
  const { error } = await supabase.from("vencimientos").delete().eq("id", Number(d.get("id"))).eq("comercio_id", a.comercio.id);
  if (error) throw new Error(motivo(error, "borrar el vencimiento"));
  refresh();
}

// ---------------------------------------------------------------------
// "Ya lo pedí" (Qué reponer)
// ---------------------------------------------------------------------
// Anota que se le pidió al proveedor (o "sin proveedor" con null), con cuánto
// de cada producto. Reemplaza lo anotado antes para ese proveedor.
export async function anotarPedido(proveedor: number | null, items: Record<number, number>, costo?: number | null): Promise<Resultado & { en?: string }> {
  const { a, supabase } = await con("productos");
  const limpio = Object.fromEntries(
    Object.entries(items)
      .map(([id, n]) => [Number(id), redondear3(Number(n))] as const)
      .filter(([id, n]) => Number.isInteger(id) && id > 0 && Number.isFinite(n) && n > 0 && n <= 99_999)
      .slice(0, 500)
      .map(([id, n]) => [String(id), n]),
  );
  const en = new Date().toISOString();
  const costo_estimado = costo != null && Number.isFinite(costo) && costo > 0 ? Math.round(costo * 100) / 100 : null;
  const op = proveedor == null ? "is" : "eq";
  // El que quedó abierto de hace más de 3 semanas va al historial como "no llegó".
  await supabase
    .from("pedidos_proveedor")
    .update({ estado: "vencido" })
    .eq("comercio_id", a.comercio.id)
    .filter("proveedor_id", op, proveedor)
    .eq("estado", "pedido")
    .lt("creado_en", new Date(Date.now() - DIAS_PEDIDO * 86_400_000).toISOString());
  // Si hay uno abierto se reemplaza (se pidió de nuevo); si no, uno nuevo.
  const { data: cambiado, error: e1 } = await supabase
    .from("pedidos_proveedor")
    .update({ items: limpio, creado_en: en, costo_estimado })
    .eq("comercio_id", a.comercio.id)
    .filter("proveedor_id", op, proveedor)
    .eq("estado", "pedido")
    .select("id");
  if (e1) return { error: motivo(e1, "anotar el pedido") };
  if (!cambiado?.length) {
    const { error } = await supabase.from("pedidos_proveedor").insert({ comercio_id: a.comercio.id, proveedor_id: proveedor, items: limpio, creado_en: en, costo_estimado });
    if (error) return { error: motivo(error, "anotar el pedido") };
  }
  refresh();
  return { ok: "Anotado", en };
}

export async function desmarcarPedido(proveedor: number | null): Promise<Resultado> {
  const { a, supabase } = await con("productos");
  const q = supabase.from("pedidos_proveedor").delete().eq("comercio_id", a.comercio.id).eq("estado", "pedido");
  const { error } = await (proveedor == null ? q.is("proveedor_id", null) : q.eq("proveedor_id", proveedor));
  if (error) return { error: motivo(error, "desmarcar el pedido") };
  refresh();
  return { ok: "Desmarcado" };
}

// ---------------------------------------------------------------------
// Códigos de barras nuevos (el lector leyó uno que no está cargado)
// ---------------------------------------------------------------------
const limpiarCodigo = (c: string) => String(c ?? "").trim().replace(/\s+/g, "").slice(0, 60);

// Le guarda el código leído a un producto que ya estaba cargado sin él (o con otro).
export async function asignarCodigo(producto: number, codigo: string): Promise<Resultado & { nombre?: string }> {
  const { a, supabase } = await con("productos");
  const c = limpiarCodigo(codigo);
  if (!c || !Number.isInteger(producto) || producto <= 0) return { error: "Falta el código o el producto." };
  const { data: ya } = await supabase.from("productos").select("id, nombre").eq("comercio_id", a.comercio.id).eq("codigo", c).neq("id", producto).limit(1).maybeSingle();
  if (ya) return { error: `Ese código ya lo tiene “${ya.nombre}”.` };
  const { data, error } = await supabase.from("productos").update({ codigo: c }).eq("comercio_id", a.comercio.id).eq("id", producto).select("nombre").maybeSingle();
  if (error) return { error: motivo(error, "guardar el código") };
  if (!data) return { error: "No encontramos ese producto." };
  refresh();
  return { ok: `Listo: “${data.nombre}” ya tiene el código ${c}.`, nombre: data.nombre };
}

export type DatosCodigo = { nombre: string; marca: string | null; fuente: "vecired" | "openfoodfacts" };

// Precarga: qué producto es un código de barras que el comercio no tiene.
// Primero se fija si otro comercio de VeciRed lo cargó; si no, en Open Food
// Facts (base libre y gratuita de alimentos, bebidas, limpieza, perfumería y
// mascotas). Solo se manda el número del código, nada del comercio.
export async function datosDeCodigo(codigo: string): Promise<DatosCodigo | null> {
  const { a, supabase } = await con("vender");
  const c = limpiarCodigo(codigo);
  if (!c) return null;
  const { data: otros } = await supabase.from("productos").select("nombre, marca").eq("codigo", c).neq("comercio_id", a.comercio.id).limit(10);
  if (otros?.length) {
    // El nombre que más se repite.
    const cuenta = new Map<string, { n: number; marca: string | null; nombre: string }>();
    for (const o of otros) {
      const k = o.nombre.trim().toLowerCase();
      const x = cuenta.get(k);
      cuenta.set(k, { n: (x?.n ?? 0) + 1, marca: x?.marca ?? o.marca, nombre: x?.nombre ?? o.nombre.trim() });
    }
    const mejor = [...cuenta.values()].sort((x, y) => y.n - x.n)[0];
    return { nombre: mejor.nombre, marca: mejor.marca, fuente: "vecired" };
  }
  // Open Food Facts solo tiene códigos EAN/UPC (8 a 14 números).
  if (!/^\d{8,14}$/.test(c)) return null;
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${c}.json?fields=product_name,product_name_es,brands,quantity`, {
      headers: { "User-Agent": "VeciRed/1.0 (panel de comercios)" },
      signal: AbortSignal.timeout(4000),
      next: { revalidate: 86_400 },
    });
    if (!r.ok) return null;
    const j = (await r.json()) as { status?: number; product?: { product_name?: string; product_name_es?: string; brands?: string; quantity?: string } };
    const p = j.product;
    const base = (p?.product_name_es || p?.product_name || "").trim();
    if (j.status !== 1 || !base) return null;
    const marca = p?.brands?.split(",")[0]?.trim() || null;
    // "400 g e": la "e" es la marca europea de peso estimado.
    const cantidad = p?.quantity?.trim().replace(/\s+e$/i, "");
    const nombre = [base, cantidad && !base.toLowerCase().includes(cantidad.toLowerCase()) ? cantidad : ""].filter(Boolean).join(" ").slice(0, 120);
    return { nombre, marca, fuente: "openfoodfacts" };
  } catch {
    return null;
  }
}

// Conteo de stock: aplica de una vez lo contado (queda en el historial como
// "Conteo" y, si el dueño protegió el stock, pide el código una sola vez).
export async function aplicarConteo(items: { producto: number; cantidad: number }[]): Promise<{ cambiados?: number; iguales?: number; error?: string }> {
  let a, supabase;
  try {
    ({ a, supabase } = await con("productos"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  const limpios = items
    .filter((i) => Number.isInteger(i.producto) && i.producto > 0 && Number.isFinite(i.cantidad))
    .map((i) => ({ producto: i.producto, cantidad: limpiarCantidad(i.cantidad, 999999, 0) }))
    .slice(0, 5000);
  if (!limpios.length) return { error: "Todavía no contaste nada." };
  const { data, error } = await supabase.rpc("aplicar_conteo", { p_comercio: a.comercio.id, p_items: limpios });
  if (error) return { error: motivo(error, "aplicar el conteo") };
  refresh();
  return { cambiados: data?.[0]?.cambiados ?? 0, iguales: data?.[0]?.iguales ?? 0 };
}

// Rotura, robo, pérdida, vencido o uso del local: queda anotado con lo que
// valía y baja el stock (si el dueño protegió el stock, pide su código).
export async function registrarPerdida(producto: number, cantidad: number, tipo: string, nota: string): Promise<{ stock?: number | null; error?: string }> {
  let supabase;
  try {
    ({ supabase } = await con("productos"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  const cant = redondear3(Number(cantidad));
  if (!Number.isInteger(producto) || producto < 1) return { error: "Elegí el producto." };
  if (!Number.isFinite(cant) || cant <= 0 || cant > 99999) return { error: "Decí cuánto se perdió." };
  const { data, error } = await supabase.rpc("registrar_perdida", { p_producto: producto, p_cantidad: cant, p_tipo: tipo, p_nota: nota.trim().slice(0, 200) || null });
  if (error) return { error: motivo(error, "anotar la pérdida") };
  refresh();
  return { stock: data };
}

// Recetas e insumos (supabase/63_recetas_e_insumos.sql). La base controla que
// los ingredientes sean del comercio y baja su stock.
async function deReceta(que: string, f: (s: Awaited<ReturnType<typeof con>>["supabase"]) => PromiseLike<{ data?: unknown; error: { message: string; code?: string } | null }>): Promise<{ data?: unknown; error?: string }> {
  try {
    const { supabase } = await con("productos");
    const { data, error } = await f(supabase);
    if (error) return { error: motivo(error, que) };
    refresh();
    return { data };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
const esId = (n: unknown) => Number.isInteger(n) && (n as number) > 0;

export async function guardarReceta(producto: number, forma: "venta" | "tanda", rinde: number, items: { insumo: number; cantidad: number }[]): Promise<{ error?: string }> {
  if (!esId(producto) || !Array.isArray(items) || !items.every((i) => esId(i.insumo) && Number.isFinite(i.cantidad) && i.cantidad > 0) || !Number.isFinite(rinde) || rinde <= 0) return { error: "Revisá las cantidades de la receta." };
  const { error } = await deReceta("guardar la receta", (s) =>
    s.rpc("guardar_receta", { p_producto: producto, p_forma: forma, p_rinde: redondear3(rinde), p_items: items.slice(0, 41).map((i) => ({ insumo: i.insumo, cantidad: redondear3(i.cantidad) })) }),
  );
  return { error };
}

export async function borrarReceta(producto: number): Promise<{ error?: string }> {
  if (!esId(producto)) return { error: "Receta no encontrada." };
  const { error } = await deReceta("borrar la receta", (s) => s.rpc("borrar_receta", { p_producto: producto }));
  return { error };
}

// igual: ya se avisó que falta algún ingrediente y lo elaboró de todos modos.
export async function elaborarTanda(producto: number, cantidad: number, igual: boolean): Promise<{ stock?: number; error?: string }> {
  if (!esId(producto) || !Number.isFinite(cantidad) || cantidad <= 0) return { error: "Decí cuánto elaboraste." };
  const { data, error } = await deReceta("anotar la tanda", (s) => s.rpc("elaborar", { p_producto: producto, p_cantidad: redondear3(cantidad), p_igual: igual === true }));
  return error ? { error } : { stock: Number((data as { stock: number }).stock) };
}

export async function deshacerTanda(id: number): Promise<{ error?: string }> {
  if (!esId(id)) return { error: "Tanda no encontrada." };
  const { error } = await deReceta("deshacer la tanda", (s) => s.rpc("deshacer_elaboracion", { p_elaboracion: id }));
  return { error };
}

// Pases entre sucursales (supabase/52_pases_en_tres_pasos.sql): cada paso
// lo hace la sucursal del panel y toca solo su stock.
type Lista = { producto: number; cantidad: number }[];
const limpiarLista = (items: Lista) =>
  items
    .filter((i) => Number.isInteger(i.producto) && i.producto > 0 && Number.isFinite(i.cantidad) && i.cantidad > 0)
    .map((i) => ({ producto: i.producto, cantidad: limpiarCantidad(i.cantidad, 99999) }))
    .slice(0, 500);

async function paso<T>(que: string, hacer: (local: number, supabase: Awaited<ReturnType<typeof supabaseServidor>>) => PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>): Promise<{ ok?: true; dato?: T; error?: string }> {
  let a, supabase;
  try {
    ({ a, supabase } = await con("vender"));
  } catch (e) {
    return { error: (e as Error).message };
  }
  const { data, error } = await hacer(a.comercio.id, supabase);
  if (error) return { error: motivo(error, que) };
  refresh();
  return { ok: true, dato: data ?? undefined };
}

// Pedir mercadería a otra sucursal (no toca ningún stock).
export async function pedirMercaderia(a: number, items: Lista, nota: string) {
  const lista = limpiarLista(items);
  if (!lista.length) return { error: "Elegí qué mercadería pedir." };
  return paso("pedir la mercadería", (local, s) => s.rpc("pedir_mercaderia", { p_local: local, p_a: a, p_items: lista, p_nota: nota.trim().slice(0, 200) || null }));
}
// Enviar mercadería propia a otra sucursal: baja el stock de acá.
export async function enviarMercaderia(a: number, items: Lista, nota: string) {
  const lista = limpiarLista(items);
  if (!lista.length) return { error: "Elegí qué mercadería enviar." };
  return paso("enviar la mercadería", (local, s) => s.rpc("enviar_mercaderia", { p_local: local, p_a: a, p_items: lista, p_nota: nota.trim().slice(0, 200) || null }));
}
// Responder un pedido de otra sucursal: enviar (lo pedido o menos) o rechazar.
export async function despacharPedido(pase: number, items: Lista, respuesta: string) {
  const lista = limpiarLista(items);
  if (!lista.length) return { error: "Si no podés mandar nada, rechazá el pedido." };
  return paso("enviar el pedido", (local, s) => s.rpc("despachar_pedido", { p_local: local, p_pase: pase, p_items: lista, p_respuesta: respuesta.trim().slice(0, 200) || null }));
}
export async function rechazarPedido(pase: number, respuesta: string) {
  return paso("rechazar el pedido", (local, s) => s.rpc("rechazar_pedido", { p_local: local, p_pase: pase, p_respuesta: respuesta.trim().slice(0, 200) || null }));
}
// Marcar como recibido lo que mandó otra sucursal: sube el stock de acá.
export async function recibirPase(pase: number) {
  return paso("recibir la mercadería", (local, s) => s.rpc("recibir_pase", { p_local: local, p_pase: pase }));
}
// Cancelar un pedido propio o un envío que todavía no recibieron.
export async function cancelarPase(pase: number) {
  return paso("cancelar", (local, s) => s.rpc("cancelar_pase", { p_local: local, p_pase: pase }));
}

// Listas de precios (supabase/54_listas_de_precios.sql).
async function conProductos(): Promise<Awaited<ReturnType<typeof con>> | { error: string }> {
  try {
    return await con("productos");
  } catch (e) {
    return { error: (e as Error).message };
  }
}
const datosLista = (nombre: string, ajuste: number, redondeo: number) => ({
  nombre: nombre.trim().slice(0, 40),
  ajuste: Math.max(-90, Math.min(300, Math.round((Number(ajuste) || 0) * 100) / 100)),
  redondeo: [0, 1, 10, 50, 100].includes(redondeo) ? redondeo : 0,
});

export async function crearLista(nombre: string, ajuste: number, redondeo: number): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const datos = datosLista(nombre, ajuste, redondeo);
  if (!datos.nombre) return { error: "Poné un nombre a la lista, por ejemplo “Mayorista”." };
  const { count } = await c.supabase.from("listas_precios").select("id", { count: "exact", head: true }).eq("comercio_id", c.a.comercio.id);
  if ((count ?? 0) >= 10) return { error: "Podés tener hasta 10 listas." };
  const { data, error } = await c.supabase.from("listas_precios").insert({ comercio_id: c.a.comercio.id, ...datos }).select("id").single();
  if (error) return { error: error.code === "23505" ? "Ya tenés una lista con ese nombre." : motivo(error, "crear la lista") };
  refresh();
  return { ok: "Lista creada.", id: data.id };
}

export async function cambiarLista(id: number, nombre: string, ajuste: number, redondeo: number): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const datos = datosLista(nombre, ajuste, redondeo);
  if (!datos.nombre) return { error: "Poné un nombre a la lista." };
  const { error } = await c.supabase.from("listas_precios").update(datos).eq("id", id).eq("comercio_id", c.a.comercio.id);
  if (error) return { error: error.code === "23505" ? "Ya tenés una lista con ese nombre." : motivo(error, "guardar la lista") };
  refresh();
  return { ok: "Listo." };
}

export async function borrarLista(id: number): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const { error } = await c.supabase.from("listas_precios").delete().eq("id", id).eq("comercio_id", c.a.comercio.id);
  if (error) return { error: motivo(error, "borrar la lista") };
  refresh();
  return { ok: "Listo." };
}

// Precio fijo de un producto en una lista (null = vuelve a la cuenta de la lista).
export async function precioFijoEnLista(lista: number, producto: number, precio: number | null): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const tabla = () => c.supabase.from("lista_precios_items");
  if (precio == null) {
    const { error } = await tabla().delete().eq("lista_id", lista).eq("producto_id", producto).eq("comercio_id", c.a.comercio.id);
    if (error) return { error: motivo(error, "quitar el precio fijo") };
    return { ok: "Listo." };
  }
  if (!Number.isFinite(precio) || precio < 0 || precio > 9_999_999) return { error: "Revisá el precio." };
  const valor = Math.round(precio * 100) / 100;
  // Si ya tenía precio fijo se cambia; si no, se crea (la base solo deja cambiar el precio).
  const { data: cambiado, error: errorCambio } = await tabla().update({ precio: valor }).eq("lista_id", lista).eq("producto_id", producto).eq("comercio_id", c.a.comercio.id).select("producto_id");
  if (errorCambio) return { error: motivo(errorCambio, "guardar el precio") };
  if (!cambiado?.length) {
    const { error } = await tabla().insert({ lista_id: lista, producto_id: producto, comercio_id: c.a.comercio.id, precio: valor });
    if (error) return { error: motivo(error, "guardar el precio") };
  }
  return { ok: "Listo." };
}

// La lista de precios de un cliente (null = precio normal).
export async function listaDeCliente(cliente: number, lista: number | null): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const { error } = await c.supabase.from("clientes").update({ lista_id: lista }).eq("id", cliente).eq("comercio_id", c.a.comercio.id);
  if (error) return { error: motivo(error, "cambiar la lista del cliente") };
  refresh();
  return { ok: "Listo." };
}

// ---------------------------------------------------------------------
// Promos del mostrador (supabase/56_promos.sql): las arma quien maneja los
// productos; la base las aplica sola al registrar cada venta.

export type DatosPromo = {
  nombre: string;
  tipo: "cantidad" | "combo" | "descuento";
  producto: number | null;
  modo: "nxm" | "segunda" | "porcentaje" | null;
  lleva: number | null;
  paga: number | null;
  porcentaje: number | null;
  precio: number | null;
  items: { producto: number; cantidad: number }[];
  medios: string[];
  dias: number[];
  minimo: number;
  hasta: string | null;
};

const MEDIOS_PROMO = ["efectivo", "transferencia", "debito", "credito", "qr", "fiado"];
const entero = (n: unknown, min: number, max: number) => (Number.isInteger(Number(n)) && Number(n) >= min && Number(n) <= max ? Number(n) : null);

// Revisa y deja lista una promo para guardar (o devuelve qué falta).
function revisarPromo(d: DatosPromo): { error: string } | { fila: Omit<TablesInsert<"promos">, "comercio_id">; items: { producto: number; cantidad: number }[] } {
  const nombre = (d.nombre ?? "").trim().slice(0, 60);
  if (!nombre) return { error: "Poné un nombre a la promo, por ejemplo “2x1 en agujas”." };
  const dias = [...new Set((d.dias ?? []).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort();
  const hasta = d.hasta && /^\d{4}-\d{2}-\d{2}$/.test(d.hasta) ? d.hasta : null;
  const comun = { nombre, dias: dias.length === 7 ? [] : dias, hasta, producto_id: null, modo: null, lleva: null, paga: null, porcentaje: null, precio: null, medios: [] as string[], minimo: 0 };
  if (d.tipo === "cantidad") {
    if (!d.producto) return { error: "Elegí el producto de la promo." };
    if (d.modo === "nxm") {
      const lleva = entero(d.lleva, 2, 99);
      const paga = entero(d.paga, 1, 98);
      if (!lleva || !paga || paga >= lleva) return { error: "En “Llevá y pagá”, lo que paga tiene que ser menos de lo que lleva (por ejemplo 2x1 o 3x2)." };
      return { fila: { ...comun, tipo: "cantidad", producto_id: d.producto, modo: "nxm", lleva, paga }, items: [] };
    }
    if (d.modo === "segunda") {
      const porcentaje = entero(d.porcentaje, 1, 100);
      if (!porcentaje) return { error: "El descuento en la 2da unidad va de 1 a 100 %." };
      return { fila: { ...comun, tipo: "cantidad", producto_id: d.producto, modo: "segunda", porcentaje }, items: [] };
    }
    const porcentaje = entero(d.porcentaje, 1, 90);
    if (!porcentaje) return { error: "El descuento va de 1 a 90 %." };
    return { fila: { ...comun, tipo: "cantidad", producto_id: d.producto, modo: "porcentaje", porcentaje }, items: [] };
  }
  if (d.tipo === "combo") {
    const items = new Map<number, number>();
    for (const it of d.items ?? []) {
      const cantidad = entero(it.cantidad, 1, 99);
      if (it.producto && cantidad) items.set(it.producto, Math.min(99, (items.get(it.producto) ?? 0) + cantidad));
    }
    const total = [...items.values()].reduce((t, c) => t + c, 0);
    if (total < 2) return { error: "Un combo lleva al menos dos productos (o dos unidades del mismo)." };
    if (items.size > 10) return { error: "Un combo lleva hasta 10 productos distintos." };
    const precio = Number(d.precio);
    if (!Number.isFinite(precio) || precio < 0 || precio > 9_999_999) return { error: "Poné cuánto sale el combo entero." };
    return { fila: { ...comun, tipo: "combo", precio: Math.round(precio * 100) / 100 }, items: [...items].map(([producto, cantidad]) => ({ producto, cantidad })) };
  }
  const porcentaje = entero(d.porcentaje, 1, 90);
  if (!porcentaje) return { error: "El descuento va de 1 a 90 %." };
  const minimo = Math.max(0, Math.min(9_999_999, Math.round((Number(d.minimo) || 0) * 100) / 100));
  const medios = [...new Set((d.medios ?? []).filter((m) => MEDIOS_PROMO.includes(m)))];
  return { fila: { ...comun, tipo: "descuento", porcentaje, minimo, medios: medios.length === MEDIOS_PROMO.length ? [] : medios }, items: [] };
}

export async function guardarPromo(datos: DatosPromo, id?: number): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const r = revisarPromo(datos);
  if ("error" in r) return r;
  const comercio = c.a.comercio.id;
  let promo = id;
  if (id) {
    const { tipo: _tipo, ...cambios } = r.fila;
    void _tipo;
    const { error } = await c.supabase.from("promos").update(cambios).eq("id", id).eq("comercio_id", comercio);
    if (error) return { error: error.code === "23505" ? "Ya tenés una promo con ese nombre." : motivo(error, "guardar la promo") };
    if (r.fila.tipo === "combo") {
      const { error: errorBorrar } = await c.supabase.from("promo_items").delete().eq("promo_id", id).eq("comercio_id", comercio);
      if (errorBorrar) return { error: motivo(errorBorrar, "guardar el combo") };
    }
  } else {
    const { count } = await c.supabase.from("promos").select("id", { count: "exact", head: true }).eq("comercio_id", comercio);
    if ((count ?? 0) >= 30) return { error: "Podés tener hasta 30 promos. Borrá alguna que ya no uses." };
    const { data, error } = await c.supabase.from("promos").insert({ ...r.fila, comercio_id: comercio }).select("id").single();
    if (error) return { error: error.code === "23505" ? "Ya tenés una promo con ese nombre." : motivo(error, "crear la promo") };
    promo = data.id;
  }
  if (r.items.length && promo) {
    const { error } = await c.supabase.from("promo_items").insert(r.items.map((it) => ({ promo_id: promo, producto_id: it.producto, comercio_id: comercio, cantidad: it.cantidad })));
    if (error) {
      // Una promo nueva sin sus productos no sirve: se borra.
      if (!id) await c.supabase.from("promos").delete().eq("id", promo).eq("comercio_id", comercio);
      return { error: motivo(error, "guardar el combo") };
    }
  }
  refresh();
  return { ok: id ? "Listo." : "Promo creada.", id: promo };
}

export async function activarPromo(id: number, activa: boolean): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const { error } = await c.supabase.from("promos").update({ activa }).eq("id", id).eq("comercio_id", c.a.comercio.id);
  if (error) return { error: motivo(error, activa ? "activar la promo" : "pausar la promo") };
  refresh();
  return { ok: "Listo." };
}

export async function borrarPromo(id: number): Promise<Resultado> {
  const c = await conProductos();
  if ("error" in c) return c;
  const { error } = await c.supabase.from("promos").delete().eq("id", id).eq("comercio_id", c.a.comercio.id);
  if (error) return { error: motivo(error, "borrar la promo") };
  refresh();
  return { ok: "Listo." };
}
