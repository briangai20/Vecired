import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LogoVeciRed } from "@/components/logo";
import { AvisosComercio } from "@/components/panel/avisos-comercio";
import { AvisoCierre, FueraDeHorario } from "@/components/panel/fuera-de-horario";
import { ProveedorCodigo } from "@/components/panel/codigo";
import { MarcoPanel } from "@/components/panel/marco";
import type { SeccionMenu } from "@/components/panel/menu-panel";
import { accesoPanel, estadoSeccion, NOMBRE_ROL, puede, usa } from "@/lib/panel/acceso";
import { cuantosReponer } from "@/lib/panel/consultas";
import { hoyAR } from "@/lib/panel/gestion";
import { DIAS_AVISO, sumarDias } from "@/lib/panel/vencimientos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: { default: "Panel del comercio", template: "%s · Panel | VeciRed" }, robots: { index: false } };

// El panel del comercio: otra cara de VeciRed, separada de la del vecino.
// Menú azul marino (al costado en la compu, pestañas en el celular) y la parte
// de trabajo clara con tarjetas blancas, como el prototipo de gestión.
export default function LayoutPanel({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#eef1f6]" />}>
      <Marco>{children}</Marco>
    </Suspense>
  );
}

async function Marco({ children }: { children: React.ReactNode }) {
  const r = await accesoPanel();
  if ("falta" in r) {
    if (r.falta === "sesion") redirect("/ingresar?siguiente=/panel");
    if (r.falta === "horario") return <FueraDeHorario {...r.fuera} />;
    return <SinPanel falta={r.falta} />;
  }
  const { acceso } = r;
  const supabase = await supabaseServidor();
  const [{ count: pendientes }, { count: preguntas }, { count: resenas }, reponer, { count: vencen }, { data: codigos }, { count: pases }, { count: encargos }] = await Promise.all([
    supabase.from("reservas").select("id", { count: "exact", head: true }).eq("comercio_id", acceso.comercio.id).eq("estado", "pendiente"),
    supabase.from("preguntas").select("id", { count: "exact", head: true }).eq("comercio_id", acceso.comercio.id).is("respuesta", null).is("respuesta_borrada_en", null),
    supabase.from("resenas").select("id", { count: "exact", head: true }).eq("comercio_id", acceso.comercio.id).is("respuesta", null).is("respuesta_borrada_en", null),
    // El número de "Qué reponer" (lo cuenta la base: corre en cada pantalla).
    puede(acceso, "productos") ? cuantosReponer(supabase, acceso.comercio.id) : 0,
    // Lo vencido y lo que vence en la semana (supabase/36_vencimientos.sql).
    puede(acceso, "productos")
      ? supabase.from("vencimientos").select("id", { count: "exact", head: true }).eq("comercio_id", acceso.comercio.id).is("retirado_en", null).lte("vence", sumarDias(hoyAR().fecha, DIAS_AVISO))
      : { count: 0 },
    // ¿El comercio tiene códigos de autorización? (supabase/44_codigos_registro_y_caja.sql)
    supabase.rpc("estado_codigos", { p_comercio: acceso.comercio.id }),
    // Pases que esperan a esta sucursal: pedidos para enviar y envíos para recibir.
    supabase
      .from("pases")
      .select("id", { count: "exact", head: true })
      .or(`and(origen_id.eq.${acceso.comercio.id},estado.eq.pedido),and(destino_id.eq.${acceso.comercio.id},estado.eq.enviado)`),
    // Pedidos para llevar y con envío que faltan preparar.
    usa(acceso, "encargos") ? supabase.from("encargos").select("id", { count: "exact", head: true }).eq("comercio_id", acceso.comercio.id).eq("estado", "anotado") : { count: 0 },
  ]);
  const hayCodigos = !!(codigos as { dueno?: boolean; encargado?: boolean } | null)?.dueno || !!(codigos as { encargado?: boolean } | null)?.encargado;
  const secciones: SeccionMenu[] = SECCIONES.map((s) => ({
    ...s,
    disponible: estadoSeccion(acceso, s),
    aviso: s.id === "reservas" ? pendientes ?? 0 : s.id === "preguntas" ? preguntas ?? 0 : s.id === "resenas" ? resenas ?? 0 : s.id === "reponer" ? reponer : s.id === "vencimientos" ? (vencen ?? 0) : s.id === "pases" ? (pases ?? 0) : s.id === "encargos" ? (encargos ?? 0) : 0,
  }));
  return (
    <MarcoPanel yo={acceso.usuario.id} comercio={acceso.comercio} rolNombre={NOMBRE_ROL[acceso.rol]} secciones={secciones} locales={acceso.locales} fijo={acceso.fijo}>
      <div className="print:hidden">
        {acceso.ingresoHasta ? <AvisoCierre key={acceso.ingresoHasta} hasta={acceso.ingresoHasta} /> : null}
        <AvisosComercio comercio={acceso.comercio} />
      </div>
      <ProveedorCodigo hayCodigos={hayCodigos} puedeConfigurar={acceso.rol === "dueno"}>
        {children}
      </ProveedorCodigo>
    </MarcoPanel>
  );
}

function SinPanel({ falta }: { falta: "rol" | "comercio" | "baja" }) {
  return (
    <div className="grid min-h-screen flex-1 place-items-center bg-[#eef1f6] p-4">
      <div className="caja max-w-md p-8 text-center text-marino">
        <LogoVeciRed className="mx-auto h-14 w-14" />
        <h1 className="mt-3 text-xl font-bold">{falta === "rol" ? "Tu cuenta es de comprador" : falta === "baja" ? "Tu comercio está dado de baja" : "Todavía no cargaste tu comercio"}</h1>
        <p className="mt-2 text-sm text-marino/75">
          {falta === "rol"
            ? "El panel es para los comercios. Si tenés uno, pasá tu cuenta a comerciante y cargalo: vas a seguir pudiendo reservar como siempre."
            : falta === "baja"
              ? "Nadie lo ve en VeciRed, pero guardamos tus productos y datos. Podés reactivarlo cuando quieras."
              : "Cargá los datos de tu comercio y después vas a poder usar el panel."}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link href="/comerciante" className="boton rounded-xl px-5 py-2.5 text-sm font-semibold">
            {falta === "baja" ? "Reactivar mi comercio" : falta === "rol" ? "Quiero vender" : "Cargar mi comercio"}
          </Link>
          <Link href="/" className="rounded-xl border border-marino/25 px-5 py-2.5 text-sm hover:bg-marino/5">
            Ir a VeciRed
          </Link>
        </div>
      </div>
    </div>
  );
}
