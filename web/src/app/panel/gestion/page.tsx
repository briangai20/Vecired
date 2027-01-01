import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel } from "@/lib/panel/acceso";
import { formatosDe } from "@/lib/panel/balanza";
import { pagoOnlineListo } from "@/lib/mercadopago/api";
import { modulosPara, rubrosDe, sugeridos } from "@/lib/panel/modulos";
import { GRUPOS_RUBRO } from "@/lib/panel/rubros-gestion";
import { nombreRubro } from "@/lib/rubros";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { ElegirGestion } from "./elegir";

export const metadata: Metadata = { title: "Mi gestión" };

// Cada comercio arma su panel: el rubro sugiere qué funciones le sirven y el
// dueño prende o apaga cada una. Apagar esconde, no borra.
export default async function PaginaGestion() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  if (a.rol !== "dueno") return <Bloqueado motivo="sin-permiso" />;
  const c = a.comercio.id;
  const supabase = await supabaseServidor();
  const [{ data: otros }, { count: deben }, { count: promos }, { data: guardada }] = await Promise.all([
    supabase.rpc("otras_sucursales", { p_local: c }),
    supabase.from("saldos_clientes").select("cliente_id", { count: "exact", head: true }).eq("comercio_id", c).gt("saldo", 0),
    supabase.from("promos").select("id", { count: "exact", head: true }).eq("comercio_id", c).eq("activa", true),
    // Lo elegido antes, aunque la función esté apagada: al volver a prenderla está como la dejó.
    supabase.from("gestion_comercio").select("redondeo, balanza").eq("comercio_id", c).maybeSingle(),
  ]);
  const varios = !!otros?.length;
  const sugerencia = sugeridos(a.comercio.rubro, varios);
  const suyos = rubrosDe(a.comercio.rubro);
  const modulos = modulosPara(varios, pagoOnlineListo());
  const ids = new Set(modulos.map((m) => m.id));
  const elegidas = a.funciones?.filter((id) => ids.has(id)) ?? null;
  // Lo que conviene saber antes de apagar algo que se está usando.
  const ojo: Record<string, string | undefined> = {
    clientes: deben ? `${deben === 1 ? "1 cliente te debe" : `${deben} clientes te deben`} plata: apagada, no lo vas a ver ni te vamos a avisar.` : undefined,
    promos: promos ? `Tenés ${promos === 1 ? "1 promo activa" : `${promos} promos activas`}: apagada, no se ${promos === 1 ? "aplica" : "aplican"} al cobrar.` : undefined,
  };

  return (
    <>
      <Encabezado titulo="Mi gestión" detalle="Elegí qué funciones usa tu comercio. Lo que apagues no aparece en el panel, y podés volver a prenderlo cuando quieras." />
      <p className="mb-4 rounded-xl border-l-4 border-naranja bg-naranja/10 px-3 py-2 text-sm">
        {elegidas === null ? (
          <>
            <b>Hoy ves todas las funciones{modulos.some((m) => m.desde) ? ", menos las nuevas" : ""}.</b> Te dejamos prendidas las que más se usan en {nombreRubro(a.comercio.rubro)}: cambiá lo que quieras y confirmá.
          </>
        ) : (
          <>
            <b>Apagar no borra nada.</b> Si volvés a prender una función, está todo como lo dejaste.
          </>
        )}
        {varios ? ` Esto es solo para ${a.comercio.nombre} (${a.comercio.direccion}): cada sucursal tiene su gestión.` : ""}
      </p>
      <ElegirGestion
        rubro={nombreRubro(a.comercio.rubro)}
        rubroInicial={{ id: suyos.length === 1 ? suyos[0].id : null, grupo: suyos[0]?.grupo ?? GRUPOS_RUBRO[0] }}
        varios={varios}
        elegidas={elegidas}
        redondeo={guardada?.redondeo ?? 10}
        balanza={formatosDe(guardada?.balanza)}
        opciones={modulos.map((m) => ({ id: m.id, nombre: m.nombre, detalle: m.detalle, icono: m.icono, nueva: !!m.desde, sugerida: sugerencia.includes(m.id), ojo: ojo[m.id] }))}
      />
      <p className="mt-5 text-sm text-marino/65">
        Siempre están: resumen, reservas, venta de mostrador, preguntas, reseñas, productos y stock, ofertas, ventas y caja, estadísticas y los datos de tu cuenta.
      </p>
    </>
  );
}
