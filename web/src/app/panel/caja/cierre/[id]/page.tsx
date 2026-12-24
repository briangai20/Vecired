import type { Metadata } from "next";
import { BotonWhatsapp } from "@/components/panel/boton-whatsapp";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { BotonPDF } from "@/components/panel/boton-pdf";
import { BotonImprimir } from "@/app/panel/comprobante/[numero]/imprimir";
import { Bloqueado } from "@/components/panel/partes";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { MEDIOS } from "@/lib/panel/gestion";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Resumen del cierre" };

type Detalle = { porMedio?: Record<string, number>; vendido?: number; fiado?: number; cobrado?: number; entradas?: number; salidas?: number; devuelto?: number; absorbido?: number;
  apertura?: number | null; // lo que tenía que haber al abrir el turno
  // Solo si el turno juntó varios días (la caja no se cerró a la noche).
  porDia?: { dia: string; vendido: number; entro: number; efectivo: number; porMedio: Record<string, number> }[];
};

// Resumen de un cierre de caja: para imprimir, guardar en PDF o mandar por
// WhatsApp (al socio, al dueño o a uno mismo).
export default async function PaginaCierre({ params }: { params: Promise<{ id: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "caja")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await supabaseServidor();
  const { data: ci } = await supabase.from("caja_cierres").select("*").eq("comercio_id", a.comercio.id).eq("id", id).maybeSingle();
  if (!ci) notFound();

  const d = (ci.detalle ?? {}) as Detalle;
  const fmt = (f: string) =>
    new Date(f).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const esperado = Number(ci.efectivo_esperado);
  const contado = Number(ci.efectivo_contado);
  const dif = contado - esperado;
  const textoDif = dif === 0 ? "Cerró justo" : dif > 0 ? `Sobraron ${plata(dif)}` : `Faltaron ${plata(-dif)}`;
  const medios = MEDIOS.filter((m) => d.porMedio?.[m.v]);
  const diaLargo = (dia: string) => new Date(`${dia}T12:00:00-03:00`).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const mediosDe = (pm: Record<string, number>) =>
    MEDIOS.filter((m) => pm[m.v])
      .map((m) => `${m.t} ${plata(pm[m.v])}`)
      .join(" · ");
  const entro = (d.vendido ?? 0) - (d.fiado ?? 0) + (d.cobrado ?? 0) + (d.entradas ?? 0) - (d.salidas ?? 0) - (d.devuelto ?? 0) - (d.absorbido ?? 0);

  const filas: [string, string, string?][] = [
    ["Vendido en el local", plata(Number(ci.total_ventas))],
    ...(d.fiado ? [["Cuenta corriente (no entró)", `−${plata(d.fiado)}`, "text-[#b45309]"] as [string, string, string]] : []),
    ...(d.cobrado ? [["Cobros de cuentas corrientes", `+${plata(d.cobrado)}`] as [string, string]] : []),
    ...(d.entradas ? [["Ingresos de plata", `+${plata(d.entradas)}`] as [string, string]] : []),
    ...(d.salidas ? [["Gastos y retiros", `−${plata(d.salidas)}`] as [string, string]] : []),
    ...(d.absorbido ? [["No cobrado (redondeo o sin cambio)", `−${plata(d.absorbido)}`] as [string, string]] : []),
    ...(d.devuelto ? [["Devoluciones", `−${plata(d.devuelto)}`] as [string, string]] : []),
  ];

  // Turno por cajero: si al abrir contó otra cosa que lo que habían dejado.
  const difApertura = d.apertura == null ? 0 : Number(ci.fondo_inicial) - Number(d.apertura);
  const textoApertura = difApertura ? `Al abrir ${difApertura > 0 ? "sobraban" : "faltaban"} ${plata(Math.abs(difApertura))} (tenía que haber ${plata(Number(d.apertura))})` : "";

  const texto =
    `${ci.cajero ? `Turno de ${ci.cajero} en` : "Cierre de caja de"} ${a.comercio.nombre}\n` +
    `Turno: ${fmt(ci.desde)} a ${fmt(ci.hasta)}\n` +
    filas.map(([t, v]) => `${t}: ${v}`).join("\n") +
    `\nEntró a la caja: ${plata(entro)}\n` +
    (medios.length ? `Por medio de pago:\n${medios.map((m) => `• ${m.t}: ${plata(d.porMedio![m.v])}`).join("\n")}\n` : "") +
    (d.porDia?.length ? `Día por día:\n${d.porDia.map((x) => `• ${diaLargo(x.dia)}: entró ${plata(x.entro)} (${mediosDe(x.porMedio) || "sin plata"})`).join("\n")}\n` : "") +
    `Efectivo esperado: ${plata(esperado)} (fondo ${plata(Number(ci.fondo_inicial))})\n` +
    (textoApertura ? `${textoApertura}\n` : "") +
    `Efectivo contado: ${plata(contado)} → ${textoDif}\n` +
    `Queda en la caja: ${plata(Number(ci.deja_en_caja))}` +
    (ci.nota ? `\nNota: ${ci.nota}` : "");

  return (
    <div className="mx-auto max-w-sm">
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <BotonImprimir conPDF />
        <BotonPDF texto={texto} nombre={`Cierre de caja ${ci.id}`} className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Guardar PDF
        </BotonPDF>
        <BotonWhatsapp telefono={null} texto={texto} className="rounded-xl bg-[#25d366] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1ebe5a]">
          Mandar por WhatsApp
        </BotonWhatsapp>
        <Link href="/panel/caja" className="rounded-xl border border-marino/20 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-marino/5">
          Volver a la caja
        </Link>
      </div>

      <article className="caja hoja p-5 text-sm text-marino">
        <header className="border-b border-dashed border-marino/30 pb-3 text-center">
          <h1 className="text-lg font-black">{ci.cajero ? `Turno de ${ci.cajero}` : "Cierre de caja"}</h1>
          <p className="text-xs">{a.comercio.nombre}</p>
          <p className="mt-1 text-xs text-marino/65">
            Turno del {fmt(ci.desde)}
            <br />
            al {fmt(ci.hasta)}
          </p>
        </header>

        <dl className="mt-2 space-y-1">
          {filas.map(([t, v, clase]) => (
            <div key={t} className={`flex justify-between ${clase ?? ""}`}>
              <dt>{t}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
          <div className="flex justify-between border-t border-marino/15 pt-1 text-base">
            <dt className="font-bold">Entró a la caja</dt>
            <dd className="font-black">{plata(entro)}</dd>
          </div>
        </dl>

        {medios.length ? (
          <div className="mt-3 border-t border-dashed border-marino/30 pt-2">
            <p className="text-xs font-semibold text-marino/70">Por medio de pago</p>
            <ul className="mt-1 space-y-0.5">
              {medios.map((m) => (
                <li key={m.v} className="flex justify-between">
                  <span>{m.t}</span>
                  <span className="font-semibold">{plata(d.porMedio![m.v])}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {d.porDia?.length ? (
          <div className="mt-3 border-t border-dashed border-marino/30 pt-2">
            <p className="text-xs font-semibold text-marino/70">Día por día (la caja no se cerró a la noche)</p>
            <ul className="mt-1 space-y-1">
              {d.porDia.map((x) => (
                <li key={x.dia}>
                  <div className="flex justify-between gap-2">
                    <span className="first-letter:uppercase">{diaLargo(x.dia)}</span>
                    <span className="font-semibold">{plata(x.entro)}</span>
                  </div>
                  <p className="text-xs text-marino/60">{mediosDe(x.porMedio) || "Sin plata que entrara"}</p>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <dl className="mt-3 space-y-1 border-t border-dashed border-marino/30 pt-2">
          <div className="flex justify-between">
            <dt>Fondo con el que abrió</dt>
            <dd>{plata(Number(ci.fondo_inicial))}</dd>
          </div>
          {textoApertura ? <p className="text-xs text-[#b45309]">{textoApertura}.</p> : null}
          <div className="flex justify-between">
            <dt>Efectivo esperado</dt>
            <dd className="font-semibold">{plata(esperado)}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Efectivo contado</dt>
            <dd className="font-semibold">{plata(contado)}</dd>
          </div>
          <div className={`flex justify-between rounded-lg px-2 py-1 font-bold ${dif === 0 ? "bg-[#15803d]/10 text-[#15803d]" : dif > 0 ? "bg-[#b45309]/10 text-[#b45309]" : "bg-[#c92a2a]/10 text-[#c92a2a]"}`}>
            <dt>{textoDif}</dt>
            <dd>{dif ? plata(Math.abs(dif)) : "✓"}</dd>
          </div>
          <div className="flex justify-between">
            <dt>Quedó en la caja</dt>
            <dd className="font-semibold">{plata(Number(ci.deja_en_caja))}</dd>
          </div>
        </dl>
        {ci.nota ? <p className="mt-2 text-xs">Nota: {ci.nota}</p> : null}
      </article>
    </div>
  );
}
