import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Dato, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { cuentasProveedores, resumenDeudas } from "@/lib/panel/deudas";
import { nombreComprobante } from "@/lib/panel/factura";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { traerDeudas } from "./datos";
import { AnotarDeuda, CuentaDe, Pagos } from "./deudas";

export const metadata: Metadata = { title: "Cuánto les debo" };

// Lo que se les debe a los proveedores, qué vence y los pagos.
export default async function PaginaDeudas({ searchParams }: { searchParams: Promise<{ proveedor?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "deudas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const abierto = Number((await searchParams).proveedor) || null;
  const supabase = await supabaseServidor();
  const [{ compras, movimientos }, { data: proveedores }] = await Promise.all([
    traerDeudas(supabase, a.comercio.id),
    supabase.from("proveedores").select("id, nombre").eq("comercio_id", a.comercio.id).order("nombre"),
  ]);
  const hoy = hoyAR().fecha;
  const cuentas = cuentasProveedores(compras, movimientos);
  const t = resumenDeudas(cuentas, hoy);
  const nombreDe = new Map((proveedores ?? []).map((p) => [p.id, p.nombre]));
  const nombre = (id: number | null) => (id == null ? "Compras sin proveedor" : (nombreDe.get(id) ?? "Proveedor"));
  const que = new Map(compras.map((c) => [c.id, [nombreComprobante(c.comprobante), c.numero].filter(Boolean).join(" ") || (c.remito ? `Remito ${c.remito}` : "Compra")]));
  const cosas = (n: number) => (n === 1 ? "1 pago" : `${n} pagos`);

  return (
    <>
      <Encabezado titulo="Cuánto les debo" detalle="Lo que compraste a pagar, cuándo vence y lo que ya pagaste." />
      <PartesSeccion acceso={a} actual="deudas" />
      <div className="mb-5 grid gap-3 sm:grid-cols-3">
        <Dato titulo="Debés en total" valor={plata(t.total)} />
        <Dato titulo="Vencido" valor={plata(t.vencido)} detalle={t.vencidas ? cosas(t.vencidas) : "Nada vencido"} alerta={t.vencidas > 0} />
        <Dato titulo="Vence en los próximos 7 días" valor={plata(t.semana)} detalle={t.enSemana ? cosas(t.enSemana) : "Nada por vencer"} />
      </div>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="min-w-0 space-y-3">
          {cuentas.map((c) => (
            <CuentaDe
              key={c.proveedor ?? "sin"}
              proveedor={c.proveedor}
              nombre={nombre(c.proveedor)}
              saldo={c.saldo}
              hoy={hoy}
              abierto={cuentas.length === 1 || (abierto != null && c.proveedor === abierto)}
              deudas={c.deudas.map((d) => ({ ...d, que: d.compra ? (que.get(d.compra) ?? "Compra") : (d.nota ?? "Deuda anotada") }))}
            />
          ))}
          {cuentas.length ? null : <p className="caja p-6 text-center text-sm text-marino/65">No les debés nada a tus proveedores.</p>}
          <p className="text-xs text-marino/65">
            Una compra aparece acá si la cargás con “Cuenta corriente” como forma de pago, o con la fecha en que vence el pago. Lo que pagaste de contado no se suma.
          </p>
        </section>
        <div className="min-w-0 space-y-5">
          <section className="caja p-4 sm:p-5">
            <h2 className="text-base font-bold">Anotar una deuda de antes</h2>
            <AnotarDeuda proveedores={proveedores ?? []} hoy={hoy} />
          </section>
          <section className="caja p-4 sm:p-5">
            <h2 className="text-base font-bold">Últimos pagos y deudas anotadas</h2>
            <Pagos movimientos={movimientos.slice(0, 100).map((m) => ({ ...m, monto: Number(m.monto), nombre: nombre(m.proveedor_id), que: m.compra_id ? (que.get(m.compra_id) ?? null) : null }))} />
          </section>
        </div>
      </div>
    </>
  );
}
