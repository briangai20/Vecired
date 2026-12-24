import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { mpListo } from "@/lib/mercadopago/api";
import { devueltaAparte } from "@/lib/mercadopago/piezas";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonDesconectar } from "./desconectar";

export const metadata: Metadata = { title: "Cobros con Mercado Pago" };

const plata = (n: number) => `$ ${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
const ESTADOS: Record<string, string> = { creado: "Esperando el pago", pagado: "Pagado", cancelado: "Cancelado", vencido: "Venció", rechazado: "Rechazado", devuelto: "Devuelto" };

// El dueño conecta su cuenta de Mercado Pago: la plata de los cobros le entra
// directo a él (VeciRed no la toca).
export default async function PaginaMercadoPago({ searchParams }: { searchParams: Promise<{ error?: string; conectada?: string }> }) {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "cobros")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const { error, conectada } = await searchParams;
  const supabase = await supabaseServidor();
  const [{ data: conexion }, { data: cobros }] = await Promise.all([
    supabase.rpc("mp_conexion", { p_comercio: a.comercio.id }),
    supabase.from("mp_cobros").select("id, monto, estado, medio, creado_en, venta_id, detalle").eq("comercio_id", a.comercio.id).order("creado_en", { ascending: false }).limit(15),
  ]);
  const deVentas = (cobros ?? []).flatMap((x) => (x.estado === "pagado" && x.venta_id ? [x.venta_id] : []));
  const { data: anuladas } = deVentas.length ? await supabase.from("ventas").select("id").in("id", deVentas).not("anulada_en", "is", null) : { data: [] };
  const anulada = new Set((anuladas ?? []).map((v) => v.id));
  const c = conexion?.[0];
  const habilitado = mpListo();

  return (
    <>
      <Encabezado titulo="Cobros con Mercado Pago" detalle="Conectá tu cuenta y cobrá con QR en el mostrador. La plata entra directo a tu cuenta de Mercado Pago." />
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border-l-4 border-[#b42318] bg-[#b42318]/10 px-3 py-2 text-sm">
          {error}
        </p>
      ) : conectada ? (
        <p role="status" className="mb-4 rounded-xl border-l-4 border-[#15803d] bg-[#15803d]/10 px-3 py-2 text-sm">
          <b>¡Listo! Tu cuenta quedó conectada.</b> Ya podés cobrar con QR desde la venta de mostrador.
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="caja p-5">
          <h2 className="text-lg font-black">Tu cuenta</h2>
          {c ? (
            <>
              <p className="mt-2 text-sm">
                <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#15803d]" aria-hidden />
                <b>Conectada</b> desde el {new Date(c.conectada_en).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })} (usuario N.º {c.mp_usuario} de Mercado Pago).
              </p>
              <p className="mt-2 text-sm text-marino/70">
                En el mostrador, elegí <b>QR</b> como medio de pago y tocá <b>Cobrar</b>: aparece un QR con el monto. Cuando el cliente paga, la venta se registra sola.
              </p>
              {a.rol === "dueno" ? <BotonDesconectar /> : null}
            </>
          ) : a.rol !== "dueno" ? (
            <p className="mt-2 text-sm text-marino/70">Todavía no está conectada. Pedile al dueño del comercio que la conecte.</p>
          ) : !habilitado ? (
            <p className="mt-2 text-sm text-marino/70">Muy pronto vas a poder conectar tu cuenta de Mercado Pago desde acá.</p>
          ) : (
            <>
              <p className="mt-2 text-sm text-marino/70">
                Vas a entrar a Mercado Pago con tu cuenta y autorizar a VeciRed a crear cobros en ella. VeciRed nunca ve tu clave ni puede sacar plata de tu cuenta.
              </p>
              {/* Un enlace común (no Link): la ruta manda a Mercado Pago. */}
              <a href="/panel/mercadopago/conectar" className="boton mt-4 inline-block rounded-xl px-5 py-2.5 text-sm font-semibold">
                Conectar Mercado Pago
              </a>
            </>
          )}
        </section>

        <section className="caja p-5">
          <h2 className="text-lg font-black">Cómo funciona</h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-marino/80">
            <li>El QR se puede pagar con la app de Mercado Pago o con la de muchos bancos y billeteras.</li>
            <li>Si paga con débito o crédito, la venta queda con ese medio; si no, como QR.</li>
            <li>Mercado Pago te cobra su comisión de siempre por cada cobro. VeciRed no cobra nada extra.</li>
            <li>Si anulás una venta cobrada con QR, podés devolverle la plata al cliente ahí mismo.</li>
            <li>El QR vence a los 15 minutos si nadie lo paga.</li>
          </ul>
        </section>
      </div>

      {cobros?.length ? (
        <section className="caja mt-5 p-5">
          <h2 className="text-lg font-black">Últimos cobros</h2>
          <ul className="mt-2 divide-y divide-(--t-borde) text-sm">
            {cobros.map((x) => (
              <li key={x.id} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2">
                <span>
                  {new Date(x.creado_en).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })} ·{" "}
                  <b>{plata(Number(x.monto))}</b>
                </span>
                <span className={x.estado === "pagado" ? "font-semibold text-[#15803d]" : "text-marino/60"}>
                  {ESTADOS[x.estado] ?? x.estado}
                  {x.estado === "pagado" && !x.venta_id ? " · falta registrar la venta" : ""}
                  {x.venta_id && anulada.has(x.venta_id) ? (devueltaAparte(x.detalle) ? " · venta anulada, devuelto por otro medio" : " · venta anulada, falta devolver la plata") : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
