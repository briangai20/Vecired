import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Bloqueado, Encabezado } from "@/components/panel/partes";
import { accesoPanel, estadoSeccion, usa } from "@/lib/panel/acceso";
import { SECCIONES } from "@/lib/panel/secciones";
import { ConfigurarImpresora } from "./configurar";

export const metadata: Metadata = { title: "Impresora y cajón" };

// La impresora de tickets y el cajón de plata de este equipo (lib/panel/impresora.ts).
export default async function PaginaImpresora() {
  const r = await accesoPanel();
  if ("falta" in r) redirect("/panel");
  const a = r.acceso;
  const estado = estadoSeccion(a, SECCIONES.find((s) => s.id === "impresora")!);
  if (estado !== "ok") return <Bloqueado motivo={estado} plan={a.plan} />;
  return (
    <>
      <Encabezado titulo="Impresora y cajón" detalle="El ticket sale al cobrar y el cajón se abre solo. Se configura en cada compu o celular donde cobrás: lo que elijas acá vale para este equipo." />
      <ConfigurarImpresora conTurnos={usa(a, "turnos")} comercio={{ nombre: a.comercio.nombre, direccion: a.comercio.direccion, whatsapp: a.comercio.whatsapp }} />
    </>
  );
}
