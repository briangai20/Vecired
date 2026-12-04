import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Mostrador, type VentaHoy } from "@/components/gestion/mostrador";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { fechaAR } from "@/lib/formato";
import { accesoPanel, estadoSeccion, incluye, puede } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado } from "@/lib/supabase/todas";

export const metadata: Metadata = { title: "Venta de mostrador" };

export default async function PaginaMostrador() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "mostrador")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const conFiado = incluye(a, "gestion");
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const [{ data: productos }, { data: ventas }, { data: clientes }, { data: saldos }] = await Promise.all([
    paginado((d, h) => supabase
      .from("productos")
      .select("id, nombre, precio, stock, stock_minimo, modo, codigo, marca, grupo, medida, material, activo")
      .eq("comercio_id", a.comercio.id)
      .order("nombre").range(d, h)),
    supabase
      .from("ventas")
      .select("id, numero, total, medio_pago, creada_en, anulada_en, cliente:clientes(nombre), venta_items(nombre, cantidad)")
      .eq("comercio_id", a.comercio.id)
      .gte("creada_en", `${fechaAR(ahora)}T00:00:00-03:00`)
      .order("creada_en", { ascending: false })
      .limit(200),
    conFiado ? paginado((d, h) => supabase.from("clientes").select("id, nombre, limite, telefono").eq("comercio_id", a.comercio.id).order("nombre").range(d, h)) : Promise.resolve({ data: [] }),
    conFiado ? paginado((d, h) => supabase.from("saldos_clientes").select("cliente_id, saldo").eq("comercio_id", a.comercio.id).order("cliente_id").range(d, h)) : Promise.resolve({ data: [] }),
  ]);
  const saldo = new Map((saldos ?? []).map((s) => [s.cliente_id, Number(s.saldo)]));
  const hora = (f: string) => new Date(f).toLocaleTimeString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <Encabezado
        titulo="Venta de mostrador"
        detalle="Tocá los productos (o leé el código de barras), elegí cómo pagó y cobrá. Baja el mismo stock que las reservas de VeciRed."
      />
      <div className="caja p-4 sm:p-5">
        <Mostrador
          comercioId={a.comercio.id}
          comercioNombre={a.comercio.nombre}
          puedeAnular={puede(a, "productos")}
          conFiado={conFiado}
          clientes={(clientes ?? []).map((c) => ({ id: c.id, nombre: c.nombre, limite: c.limite == null ? null : Number(c.limite), saldo: saldo.get(c.id) ?? 0, telefono: c.telefono }))}
          productos={(productos ?? []).map((p) => ({
            id: p.id,
            nombre: p.nombre,
            precio: p.precio,
            stock: p.stock,
            minimo: p.stock_minimo,
            exacto: p.modo === "exacto",
            codigo: p.codigo,
            grupo: p.grupo,
            texto: [p.nombre, p.marca, p.codigo, p.grupo, p.medida, p.material].filter(Boolean).join(" "),
            activo: p.activo,
          }))}
          ventasHoy={(ventas ?? []).map(
            (v): VentaHoy => ({
              id: v.id,
              numero: v.numero,
              total: Number(v.total),
              medio: v.medio_pago,
              hora: hora(v.creada_en),
              anulada: !!v.anulada_en,
              cliente: v.cliente?.nombre ?? null,
              detalle: (v.venta_items ?? []).map((i) => `${i.cantidad} × ${i.nombre}`).join(", "),
            }),
          )}
        />
      </div>
    </>
  );
}
