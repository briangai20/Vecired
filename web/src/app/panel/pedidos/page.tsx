import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion } from "@/lib/panel/acceso";
import { aEncargo, COLUMNAS_ENCARGO } from "@/lib/panel/encargos-datos";
import { SECCIONES } from "@/lib/panel/secciones";
import { supabaseServidor } from "@/lib/supabase/servidor";
import { Pedidos } from "./pedidos";

export const metadata: Metadata = { title: "Pedidos y envíos" };

// Pedidos para llevar y con envío (supabase/65_pedidos_y_envios.sql). Se anotan
// y se cobran en el mostrador; acá se ve en qué anda cada uno.
export default async function PaginaPedidos() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "encargos")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  const supabase = await supabaseServidor();
  const [{ data: abiertos }, { data: cerrados }] = await Promise.all([
    supabase.from("encargos").select(COLUMNAS_ENCARGO).eq("comercio_id", a.comercio.id).in("estado", ["anotado", "listo", "en_camino"]).order("creado_en").limit(300),
    supabase.from("encargos").select(COLUMNAS_ENCARGO).eq("comercio_id", a.comercio.id).in("estado", ["entregado", "cancelado"]).order("terminado_en", { ascending: false }).limit(40),
  ]);
  return (
    <>
      <Encabezado
        titulo="Pedidos y envíos"
        detalle="Lo que te piden por teléfono, por WhatsApp o en el local: qué hay que preparar, qué está listo y qué está en la calle."
        acciones={
          <Link href="/panel/mostrador?pedido=nuevo" className="boton rounded-xl px-4 py-2.5 text-sm font-semibold">
            + Anotar un pedido
          </Link>
        }
      />
      <Pedidos comercio={a.comercio.nombre} abiertos={(abiertos ?? []).map(aEncargo)} cerrados={(cerrados ?? []).map(aEncargo)} />
    </>
  );
}
