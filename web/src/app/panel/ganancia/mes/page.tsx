import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Flecha } from "@/components/panel/elegir-dia";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { PartesSeccion } from "@/components/panel/partes-seccion";
import { accesoPanel, estadoSeccion, puede, usa } from "@/lib/panel/acceso";
import { reservasRetiradas, resumenVentas } from "@/lib/panel/consultas";
import { correrMes, cuentaDelMes, esMes, inicioMes, juntar, nombreMes } from "@/lib/panel/ganancia-mes";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { paginado, todas } from "@/lib/supabase/todas";
import { Cuenta } from "./cuenta";
import { GastosCaja, OtrosGastos } from "./gastos";

export const metadata: Metadata = { title: "Cuánto gané este mes" };

// La cuenta del mes: lo vendido, menos lo que costó y los gastos.
export default async function PaginaGananciaMes({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "ganancia_mes")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;

  const pedido = (await searchParams).mes;
  const actual = hoyAR().fecha.slice(0, 7);
  const mes = esMes(pedido) && pedido <= actual && pedido >= "2020-01" ? pedido : actual;
  const anterior = correrMes(mes, -1);
  const desde = inicioMes(mes);
  const hasta = inicioMes(correrMes(mes, 1));
  const comercio = a.comercio.id;
  const supabase = await supabaseServidor();
  const [ventas, reservas, costos, { data: perdidas }, { data: caja }, { data: absorbidos }, { data: gastos }] = await Promise.all([
    resumenVentas(supabase, comercio, desde, hasta),
    reservasRetiradas(supabase, comercio, desde),
    todas((d, h) => supabase.rpc("costos_al", { p_comercio: comercio, p_hasta: hasta }).order("producto_id").range(d, h)),
    paginado((d, h) => supabase.from("perdidas").select("cantidad, costo_unitario").eq("comercio_id", comercio).gte("creada_en", desde).lt("creada_en", hasta).order("id").range(d, h)),
    paginado((d, h) => supabase.from("caja_movimientos").select("id, tipo, monto, concepto, es_mercaderia").eq("comercio_id", comercio).in("tipo", ["gasto", "absorbido"]).gte("creado_en", desde).lt("creado_en", hasta).order("id").range(d, h)),
    paginado((d, h) => supabase.from("ventas").select("absorbido").eq("comercio_id", comercio).is("anulada_en", null).gt("absorbido", 0).gte("creada_en", desde).lt("creada_en", hasta).order("id").range(d, h)),
    supabase.from("gastos_mes").select("id, mes, concepto, monto").eq("comercio_id", comercio).in("mes", [`${mes}-01`, `${anterior}-01`]).order("id"),
  ]);

  const deCaja = (caja ?? []).filter((m) => m.tipo === "gasto").map((m) => ({ id: m.id, concepto: m.concepto, monto: Number(m.monto), mercaderia: m.es_mercaderia }));
  const gastosCaja = juntar(deCaja.filter((g) => !g.mercaderia));
  const mercaderia = juntar(deCaja.filter((g) => g.mercaderia));
  const otros = (gastos ?? []).filter((g) => g.mes.startsWith(mes)).map((g) => ({ id: g.id, concepto: g.concepto, monto: Number(g.monto) }));
  const cargados = new Set(otros.map((g) => g.concepto.trim().toLowerCase()));
  const paraCopiar = (gastos ?? []).filter((g) => g.mes.startsWith(anterior) && !cargados.has(g.concepto.trim().toLowerCase())).map((g) => g.concepto);
  const cuentaPerdidas = usa(a, "perdidas") || usa(a, "vencimientos") ? (perdidas ?? []).reduce((t, p) => t + Number(p.cantidad) * Number(p.costo_unitario ?? 0), 0) : 0;
  const absorbido = [...(caja ?? []).filter((m) => m.tipo === "absorbido").map((m) => Number(m.monto)), ...(absorbidos ?? []).map((v) => Number(v.absorbido))].reduce((t, x) => t + x, 0);
  const c = cuentaDelMes({
    local: ventas.total,
    productos: ventas.productos,
    reservas: reservas.filter((x) => x.en < hasta),
    costos: new Map(costos.map((x) => [x.producto_id, Number(x.costo_unitario)])),
    perdidas: cuentaPerdidas,
    absorbido,
    caja: gastosCaja,
    otros,
  });

  const boton = "flex h-11 items-center gap-1 rounded-xl border border-marino/20 bg-white font-semibold hover:bg-marino/5";
  return (
    <>
      <Encabezado
        titulo="Cuánto gané este mes"
        detalle="Lo que vendiste, menos lo que te costó y los gastos."
        acciones={
          <div className="flex items-center gap-1 text-sm">
            <Link href={`/panel/ganancia/mes?mes=${anterior}`} scroll={false} className={`${boton} pr-3.5 pl-2`} aria-label="Mes anterior">
              <Flecha hacia="atras" /> Anterior
            </Link>
            {mes < actual ? (
              <Link href={`/panel/ganancia/mes?mes=${correrMes(mes, 1)}`} scroll={false} className={`${boton} pr-2 pl-3.5`} aria-label="Mes siguiente">
                Siguiente <Flecha hacia="adelante" />
              </Link>
            ) : null}
          </div>
        }
      />
      <PartesSeccion acceso={a} actual="ganancia_mes" />
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <Cuenta c={c} mes={nombreMes(mes)} enCurso={mes === actual} perdidas={cuentaPerdidas} absorbido={absorbido} caja={gastosCaja} otros={otros} verCostos={puede(a, "productos")} compras={usa(a, "compras")} />
        <div className="min-w-0 space-y-5">
          <OtrosGastos key={mes} mes={mes} gastos={otros} copiar={paraCopiar} />
          <GastosCaja gastos={gastosCaja} mercaderia={mercaderia} />
        </div>
      </div>
    </>
  );
}
