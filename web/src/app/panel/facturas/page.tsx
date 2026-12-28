import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { arcaListo, configARCA } from "@/lib/arca/api";
import { NOMBRE_TIPO, numeroFactura } from "@/lib/arca/piezas";
import { cuitConGuiones } from "@/lib/cuit";
import { plata } from "@/lib/formato";
import { accesoPanel, estadoSeccion, puede } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { BotonProbar, FormDatosARCA } from "./datos";

export const metadata: Metadata = { title: "Facturas de ARCA" };

const ESTADO: Record<string, string> = { pendiente: "Pendiente", emitida: "Emitida", rechazada: "Rechazada" };

// Factura electrónica sin pagar ningún servicio: el comercio delega en VeciRed
// su facturación desde la página de ARCA y VeciRed pide el CAE a su nombre.
export default async function PaginaFacturas() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "facturas")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: datos }, { data: facturas }, { data: verif }] = await Promise.all([
    supabase.from("arca_datos").select("cuit, razon_social, domicilio, condicion, iva_defecto, punto_venta, inicio_actividades, ingresos_brutos, probada_en, entorno").eq("comercio_id", a.comercio.id).maybeSingle(),
    supabase.from("facturas").select("id, tipo, punto_venta, numero, total, estado, error, receptor_nombre, creada_en, entorno, reservas, venta:ventas(numero)").eq("comercio_id", a.comercio.id).order("creada_en", { ascending: false }).limit(30),
    supabase.from("verificaciones_comercio").select("cuit").eq("comercio_id", a.comercio.id).maybeSingle(),
  ]);
  const conf = configARCA();
  const habilitada = arcaListo() && conf;
  const lista = !!datos?.probada_en && datos.entorno === conf?.entorno;
  const deDueno = puede(a, "comercio");

  return (
    <>
      <Encabezado titulo="Facturas de ARCA" detalle="Hacé facturas electrónicas de tus ventas y reservas, sin pagar ningún sistema aparte: C si sos monotributista o exento, A y B si sos responsable inscripto." />

      {!habilitada ? (
        <section className="caja p-5">
          <h2 className="text-lg font-black">Muy pronto</h2>
          <p className="mt-2 text-sm text-marino/70">Estamos terminando de habilitar la factura electrónica en VeciRed. Mientras tanto, el comprobante del mostrador sigue funcionando como siempre.</p>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="caja p-5">
            <h2 className="text-lg font-black">
              {lista ? (
                <>
                  <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full bg-[#15803d]" aria-hidden />
                  Lista para facturar
                </>
              ) : (
                "Cómo empezar"
              )}
            </h2>
            {conf.entorno === "homologacion" ? (
              <p className="mt-2 rounded-xl border-l-4 border-[#b45309] bg-[#b45309]/10 px-3 py-2 text-sm">
                <b>Modo de prueba de ARCA:</b> las facturas que se hagan ahora no son válidas ni cuentan para tu monotributo.
              </p>
            ) : null}
            <ol className="mt-3 list-decimal space-y-3 pl-5 text-sm">
              <li>
                <b>Delegá la facturación en VeciRed.</b> Entrá a{" "}
                <a href="https://auth.afip.gob.ar/contribuyente_/login.xhtml" target="_blank" rel="noopener" className="underline">
                  ARCA con tu clave fiscal
                </a>{" "}
                → <b>Administrador de Relaciones de Clave Fiscal</b> → <b>Nueva relación</b> → <b>Buscar</b> → ARCA → WebServices → <b>Facturación Electrónica</b>. En “Representante” poné el CUIT de VeciRed:{" "}
                <b className="whitespace-nowrap">{cuitConGuiones(conf.cuit)}</b> y confirmá.
              </li>
              <li>
                <b>Creá un punto de venta para VeciRed.</b> En ARCA → <b>Administración de puntos de venta y domicilios</b> → Agregar, con el sistema que corresponda a tu condición: <b>“Factura Electrónica - Monotributo - Web Services”</b> si sos monotributista, <b>“RECE para aplicativo y web services”</b> si sos responsable inscripto o <b>“Comprobantes - Exento en IVA - Web Services”</b> si sos exento. Anotá el número.
              </li>
              <li>
                <b>Cargá tus datos acá abajo</b> y guardalos: VeciRed prueba sola la conexión.
              </li>
            </ol>
            <p className="mt-3 text-xs text-marino/60">VeciRed no ve ni guarda tu clave fiscal. Podés quitar la delegación cuando quieras desde el mismo Administrador de Relaciones.</p>
            {datos && !lista && deDueno ? <BotonProbar /> : null}
          </section>

          <section className="caja p-5">
            <h2 className="text-lg font-black">Tus datos fiscales</h2>
            <p className="mt-1 text-sm text-marino/70">Van impresos en cada factura.</p>
            <FormDatosARCA
              datos={datos}
              sugeridos={{ razon: a.comercio.nombre, domicilio: a.comercio.direccion, cuit: verif?.cuit ?? "" }}
              puedeEditar={deDueno}
            />
          </section>
        </div>
      )}

      <section className="caja mt-5 p-5">
        <h2 className="text-lg font-black">Últimas facturas</h2>
        {facturas?.length ? (
          <ul className="mt-3 divide-y divide-marino/10 text-sm">
            {facturas.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                <span className="min-w-0">
                  <b>{NOMBRE_TIPO[f.tipo] ?? "Comprobante"}</b> {f.numero ? numeroFactura(f.punto_venta, f.numero) : ""}
                  <span className="block text-xs text-marino/60">
                    {new Date(f.creada_en).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                    {f.venta ? ` · venta N.º ${String(f.venta.numero).padStart(5, "0")}` : f.reservas ? " · reserva" : ""}
                    {f.receptor_nombre ? ` · ${f.receptor_nombre}` : ""}
                    {f.entorno === "homologacion" ? " · prueba" : ""}
                  </span>
                  {f.estado !== "emitida" && f.error ? <span className="block text-xs break-words text-[#b42318]">{f.error}</span> : null}
                </span>
                <span className="flex items-center gap-3">
                  <span className={`text-xs font-semibold ${f.estado === "emitida" ? "text-[#15803d]" : f.estado === "rechazada" ? "text-[#b42318]" : "text-[#b45309]"}`}>{ESTADO[f.estado]}</span>
                  <b>{plata(Number(f.total))}</b>
                  {f.estado === "emitida" ? (
                    <Link href={`/panel/factura/${f.id}`} className="underline">
                      Ver
                    </Link>
                  ) : f.venta ? (
                    <Link href={`/panel/comprobante/${f.venta.numero}`} className="underline">
                      Ir a la venta
                    </Link>
                  ) : f.reservas ? (
                    <Link href={`/panel/factura/reserva/${f.reservas[0]}`} className="underline">
                      Ir a la reserva
                    </Link>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-sm text-marino/70">Todavía no hiciste facturas. Se hacen desde el comprobante de cada venta del mostrador (botón “Hacer factura”) o desde el historial de Reservas, en las que ya retiraron.</p>
        )}
      </section>
    </>
  );
}
