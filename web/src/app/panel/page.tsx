import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Dato, Encabezado } from "@/components/panel/partes";
import { IconoPanel } from "@/components/panel/iconos";
import { disponibilidad, fechaAR, plata } from "@/lib/formato";
import { accesoPanel, puede } from "@/lib/panel/acceso";
import { hayQueReponer } from "@/lib/panel/gestion";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Resumen" };

const MOTIVO: Record<string, string> = {
  venta: "Venta en el local",
  venta_anulada: "Venta anulada",
  reserva: "Reserva de VeciRed",
  devolucion: "Volvió de una reserva",
  ajuste: "Cambio a mano",
  inicial: "Producto nuevo",
  compra: "Compra al proveedor",
};

// Cómo viene el día, de un vistazo: lo que hay que atender y lo que falta.
export default async function Resumen() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const c = a.comercio;
  const supabase = await supabaseServidor();
  const ahora = new Date();
  const verNumeros = puede(a, "numeros");

  const [{ data: ventas }, { data: reservas }, { data: productos }, { data: movimientos }, { data: siempre }, { data: semana }] = await Promise.all([
    supabase.from("ventas").select("total, anulada_en").eq("comercio_id", c.id).gte("creada_en", `${fechaAR(ahora)}T00:00:00-03:00`),
    supabase.from("reservas").select("estado").eq("comercio_id", c.id).in("estado", ["pendiente", "aceptada"]),
    supabase.from("productos").select("*").eq("comercio_id", c.id).eq("activo", true),
    puede(a, "productos")
      ? supabase.from("stock_movimientos").select("id, producto_nombre, cantidad, motivo, creado_en").eq("comercio_id", c.id).order("creado_en", { ascending: false }).limit(6)
      : Promise.resolve({ data: [] }),
    // Totales desde que empezó (no se borran) y lo de los últimos 7 días.
    verNumeros ? supabase.rpc("estadisticas_comercio", { p_comercio: c.id, p_desde: "2000-01-01T00:00:00Z" }) : Promise.resolve({ data: null }),
    verNumeros ? supabase.rpc("estadisticas_comercio", { p_comercio: c.id }) : Promise.resolve({ data: null }),
  ]);
  const tot = siempre?.[0];
  const sem = semana?.[0];

  const validas = (ventas ?? []).filter((v) => !v.anulada_en);
  const totalHoy = validas.reduce((t, v) => t + Number(v.total), 0);
  const pendientes = (reservas ?? []).filter((x) => x.estado === "pendiente").length;
  const aRetirar = (reservas ?? []).filter((x) => x.estado === "aceptada").length;
  const estados = (productos ?? []).map((p) => disponibilidad(p, ahora));
  const sinStock = estados.filter((d) => d.tono === "no").length;
  const reponer = (productos ?? []).filter(hayQueReponer).length;
  const sinConfirmar = estados.filter((d) => d.texto === "Stock sin confirmar").length;
  const nombre = a.usuario.nombre.split(" ")[0];

  return (
    <>
      <Encabezado
        titulo={`Hola${nombre ? `, ${nombre}` : ""}`}
        detalle="Así viene el día: las ventas del local y las reservas de VeciRed bajan el mismo stock."
        acciones={
          <>
            {puede(a, "vender") ? (
              <Link href="/panel/mostrador" className="boton flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold">
                <IconoPanel nombre="mostrador" className="h-4 w-4" /> Nueva venta
              </Link>
            ) : null}
            {puede(a, "productos") ? (
              <Link href="/panel/productos" className="flex items-center gap-2 rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold text-marino hover:bg-marino/5">
                <IconoPanel nombre="caja" className="h-4 w-4" /> Cargar producto
              </Link>
            ) : null}
          </>
        }
      />

      {a.enPrueba ? (
        <p className="mb-4 rounded-xl border-l-4 border-naranja bg-naranja/10 px-3 py-2 text-sm text-marino">
          <b>Este es el panel nuevo.</b> Ya tiene todo lo del panel de siempre, ordenado por tareas. Si algo no te cierra, contanos.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato
          titulo="Ventas de hoy en el local"
          valor={verNumeros ? plata(totalHoy) : String(validas.length)}
          detalle={verNumeros ? `${validas.length} ${validas.length === 1 ? "venta" : "ventas"}` : "ventas"}
          href="/panel/mostrador"
        />
        <Dato titulo="Reservas para responder" valor={String(pendientes)} detalle={`${aRetirar} para retirar`} href="/panel/reservas" alerta={pendientes > 0} />
        <Dato titulo="Para reponer" valor={String(reponer)} detalle={`${sinStock} sin stock · bajo el mínimo`} href="/panel/reponer" alerta={reponer > 0} />
        <Dato titulo="Stock sin confirmar" valor={String(sinConfirmar)} detalle="Hace días que no se toca" href="/panel/productos" alerta={sinConfirmar > 0} />
      </div>

      {verNumeros && tot ? (
        <section className="caja mt-5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Desde que empezaste</h2>
            <Link href="/panel/estadisticas" className="text-sm font-semibold text-[#c2410c] hover:underline">
              Ver estadísticas
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(
              [
                ["Visitas", tot.total_vistas, sem?.total_vistas],
                ["Reservas", tot.total_reservas, sem?.total_reservas],
                ["Retiradas", tot.total_retiradas, sem?.total_retiradas],
                ["Valoración", tot.promedio_estrellas ? `${String(tot.promedio_estrellas).replace(".", ",")} ★ (${tot.total_resenas})` : "Sin reseñas", null],
              ] as const
            ).map(([t, v, ultimos]) => (
              <div key={t} className="border-l-2 border-naranja/70 pl-3">
                <p className="text-xs text-marino/65">{t}</p>
                <p className="mt-0.5 text-xl font-black">{typeof v === "number" ? v.toLocaleString("es-AR") : v}</p>
                {ultimos != null ? <p className="text-[11px] text-marino/55">+{Number(ultimos).toLocaleString("es-AR")} esta semana</p> : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {puede(a, "productos") ? (
        <section className="caja mt-5 p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">Últimos movimientos de stock</h2>
            <Link href="/panel/historial" className="text-sm font-semibold text-[#c2410c] hover:underline">
              Ver todo
            </Link>
          </div>
          {movimientos?.length ? (
            <ul className="mt-3 divide-y divide-marino/10">
              {movimientos.map((m) => (
                <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className={`w-10 shrink-0 text-right font-black ${m.cantidad > 0 ? "text-[#15803d]" : "text-[#c2410c]"}`}>
                    {m.cantidad > 0 ? `+${m.cantidad}` : m.cantidad}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{m.producto_nombre}</span>
                  <span className="shrink-0 text-xs text-marino/60">{MOTIVO[m.motivo] ?? m.motivo}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-marino/65">Todavía no hay movimientos. Cada venta, reserva o cambio de stock va a aparecer acá.</p>
          )}
        </section>
      ) : null}
    </>
  );
}
