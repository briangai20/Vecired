import type { Metadata } from "next";
import { BotonPDF } from "@/components/panel/boton-pdf";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Dato, Encabezado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { DIAS_FIADO_VIEJO } from "@/lib/panel/fiado";
import { hoyAR } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { lunesDe, nombreSemana, resumenSemana, sumarDias, textoSemana } from "@/lib/panel/semana";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { Flecha } from "@/components/panel/elegir-dia";
import { BotonImprimir } from "../comprobante/[numero]/imprimir";
import { RecibirPorMail } from "./recibir";
import { sumarCantidades } from "@/lib/panel/peso";

export const metadata: Metadata = { title: "Resumen de la semana" };

// La semana del comercio en una pantalla: para leer el lunes, mandar por
// WhatsApp (a un socio, al contador) o imprimir. Por defecto, la semana pasada.
export default async function PaginaSemana({ searchParams }: { searchParams: Promise<{ lunes?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "estadisticas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { lunes: pedido } = await searchParams;
  const estaSemana = lunesDe(hoyAR().fecha);
  const lunes = pedido && /^\d{4}-\d{2}-\d{2}$/.test(pedido) && pedido <= estaSemana ? lunesDe(pedido) : sumarDias(estaSemana, -7);
  const supabase = await supabaseServidor();
  const [s, { data: usuario }] = await Promise.all([resumenSemana(supabase, a.comercio.id, lunes, a.funciones), supabase.auth.getUser()]);
  const texto = textoSemana(s, a.comercio.nombre);
  const enCurso = lunes === estaSemana;

  return (
    <>
      <Encabezado
        titulo="Resumen de la semana"
        detalle={`Semana ${nombreSemana(lunes)}${enCurso ? " (en curso)" : ""}.`}
        acciones={
          <div className="flex items-center gap-1 text-sm print:hidden">
            <Link href={`/panel/semana?lunes=${sumarDias(lunes, -7)}`} className="flex h-11 items-center gap-1 rounded-xl border border-marino/20 bg-white pr-3.5 pl-2 font-semibold hover:bg-marino/5" aria-label="Semana anterior">
              <Flecha hacia="atras" /> Anterior
            </Link>
            {enCurso ? null : (
              <Link href={`/panel/semana?lunes=${sumarDias(lunes, 7)}`} className="flex h-11 items-center gap-1 rounded-xl border border-marino/20 bg-white pr-2 pl-3.5 font-semibold hover:bg-marino/5" aria-label="Semana siguiente">
                Siguiente <Flecha hacia="adelante" />
              </Link>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Dato
          titulo="Vendido en el local"
          valor={plata(s.ventas.total)}
          detalle={`${s.ventas.cantidad} ${s.ventas.cantidad === 1 ? "venta" : "ventas"}${s.ventas.cambio != null ? ` · ${s.ventas.cambio >= 0 ? "+" : ""}${s.ventas.cambio}% vs. la anterior` : ""}${s.ventas.devuelto ? ` · ya restadas devoluciones por ${plata(s.ventas.devuelto)}` : ""}`}
        />
        <Dato
          titulo="Ganancia estimada"
          valor={s.ganancia ? plata(s.ganancia.total) : "—"}
          detalle={s.ganancia ? `${s.ganancia.margen}% sobre lo vendido con costo` : s.ventas.cantidad ? (usa(a, "compras") ? "Cargá costos en Compras" : "Faltan los costos") : "Sin ventas"}
          href={s.ganancia || !s.ventas.cantidad || !usa(a, "compras") ? undefined : "/panel/compras"}
        />
        <Dato titulo="Reservas de VeciRed" valor={plata(s.reservas.total)} detalle={`${s.reservas.cantidad} ${s.reservas.cantidad === 1 ? "retirada" : "retiradas"}`} />
        {usa(a, "clientes") ? <Dato titulo="Te deben hoy" valor={plata(s.fiado.teDeben)} detalle={s.fiado.viejos ? `${plata(s.fiado.viejoTotal)} hace más de ${DIAS_FIADO_VIEJO} días` : `${s.fiado.clientes} ${s.fiado.clientes === 1 ? "cliente" : "clientes"}`} href="/panel/clientes?ver=deben" alerta={s.fiado.viejos > 0} /> : null}
      </div>

      <div className="mt-5 gap-5 lg:columns-2 [&>*]:mb-5 [&>*]:break-inside-avoid">
        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">Cómo te pagaron</h2>
          {s.porMedio.length ? (
            <ul className="mt-2 divide-y divide-marino/10 text-sm">
              {s.porMedio.map((m) => (
                <li key={m.medio} className="flex justify-between py-1.5">
                  <span>{m.medio}</span>
                  <b>{plata(m.total)}</b>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-marino/60">No hubo ventas en el local esta semana.</p>
          )}
          <h2 className="mt-5 text-base font-bold">Lo más vendido</h2>
          {s.masVendidos.length ? (
            <ol className="mt-2 divide-y divide-marino/10 text-sm">
              {s.masVendidos.map((p, i) => (
                <li key={p.nombre} className="flex justify-between gap-3 py-1.5">
                  <span className="min-w-0 truncate">
                    {i + 1}. {p.nombre}
                  </span>
                  <span className="shrink-0 text-marino/70">
                    {sumarCantidades([{ cantidad: p.unidades, unidad: p.unidad }])} · <b className="text-marino">{plata(p.total)}</b>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-2 text-sm text-marino/60">Todavía nada.</p>
          )}
        </section>

        <section className="caja p-4 sm:p-5">
          <h2 className="text-base font-bold">Para tener en cuenta</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {usa(a, "clientes") ? (
              <>
              <Item ok={!s.fiado.viejos} href="/panel/clientes?ver=viejos">
                {s.fiado.viejos ? `${s.fiado.viejos} ${s.fiado.viejos === 1 ? "cliente debe" : "clientes deben"} hace más de ${DIAS_FIADO_VIEJO} días (${plata(s.fiado.viejoTotal)}).` : "Nadie debe hace más de 30 días."}
              </Item>
              <Item ok>
                Vendiste {plata(s.fiado.fiadoSemana)} a cuenta corriente y cobraste {plata(s.fiado.cobradoSemana)} de lo que te debían.
              </Item>
              </>
            ) : null}
            {usa(a, "compras") ? (
              <Item ok={!s.reponer} href="/panel/reponer">
                {s.reponer ? `${s.reponer} ${s.reponer === 1 ? "producto para reponer" : "productos para reponer"}.` : "No hay nada para reponer."}
              </Item>
            ) : null}
            {s.vencen ? (
              <Item ok={false} href="/panel/vencimientos">
                {`${s.vencen} ${s.vencen === 1 ? "producto vencido o que vence" : "productos vencidos o que vencen"} esta semana.`}
              </Item>
            ) : null}
            <Item ok={!s.quietos} href="/panel/estadisticas">
              {s.quietos ? `${s.quietos} ${s.quietos === 1 ? "producto no se vendió" : "productos no se vendieron"} en 30 días: probá con una oferta.` : "Todo se movió en los últimos 30 días."}
            </Item>
            <Item ok={!s.caja.faltante} href="/panel/caja">
              {s.caja.cierres ? (s.caja.faltante ? `En los cierres de caja faltaron ${plata(s.caja.faltante)}.` : `${s.caja.cierres} ${s.caja.cierres === 1 ? "cierre de caja" : "cierres de caja"} sin faltantes.`) : "No cerraste la caja esta semana."}
            </Item>
          </ul>
        </section>
      </div>

      <section className="caja mt-5 space-y-4 p-4 sm:p-5 print:hidden">
        <div className="flex flex-wrap gap-2">
          <BotonWhatsapp telefono={null} texto={texto} className="rounded-xl bg-[#25d366] px-4 py-2.5 text-sm font-semibold text-white">
            Mandar por WhatsApp
          </BotonWhatsapp>
          <BotonPDF texto={texto} nombre={`Resumen de la semana ${lunes}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
            Guardar PDF
          </BotonPDF>
          <BotonImprimir conPDF />
        </div>
        {a.rol === "dueno" ? <RecibirPorMail inicial={usuario.user?.user_metadata?.resumen_semanal !== false} mail={usuario.user?.email ?? null} /> : null}
      </section>
    </>
  );
}

function Item({ ok, href, children }: { ok: boolean; href?: string; children: React.ReactNode }) {
  const cuerpo = (
    <>
      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-xs font-black ${ok ? "bg-[#15803d]/12 text-[#15803d]" : "bg-[#c2410c]/12 text-[#c2410c]"}`}>{ok ? "✓" : "!"}</span>
      <span className="min-w-0 flex-1">{children}</span>
      {href && !ok ? <span className="text-marino/45 print:hidden">→</span> : null}
    </>
  );
  return <li>{href && !ok ? <Link href={href} className="-mx-2 flex items-start gap-2 rounded-lg px-2 py-1 hover:bg-marino/5">{cuerpo}</Link> : <div className="flex items-start gap-2 py-1">{cuerpo}</div>}</li>;
}
