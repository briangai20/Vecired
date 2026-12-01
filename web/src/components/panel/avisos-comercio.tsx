import Link from "next/link";
import type { Tabla } from "@/lib/supabase/tipos";
import { numeroWhatsapp } from "@/lib/whatsapp";

// Avisos importantes del comercio, arriba de todas las pantallas del panel:
// si todavía no se publicó (y por qué) y si le falta el WhatsApp.
export function AvisosComercio({ comercio }: { comercio: Tabla<"comercios"> }) {
  const avisos: { clave: string; contenido: React.ReactNode; alerta?: boolean }[] = [];
  if (!comercio.aprobado && comercio.motivo_rechazo) {
    avisos.push({
      clave: "rechazo",
      alerta: true,
      contenido: (
        <>
          <b>Todavía no pudimos publicar tu comercio.</b> {comercio.motivo_rechazo} Corregilo en{" "}
          <Link href="/panel/comercio" className="font-semibold underline">
            Mi comercio
          </Link>{" "}
          y guardá: lo volvemos a revisar.
        </>
      ),
    });
  } else if (!comercio.aprobado) {
    avisos.push({
      clave: "revision",
      contenido: (
        <>
          <b>Tu comercio está en revisión.</b> Mientras tanto podés cargar productos: los vecinos lo van a ver cuando lo publiquemos.
        </>
      ),
    });
  }
  if (!numeroWhatsapp(comercio.whatsapp)) {
    avisos.push({
      clave: "whatsapp",
      alerta: true,
      contenido: (
        <>
          <b>Falta tu WhatsApp.</b> Sin él, los vecinos no pueden consultarte antes de reservar.{" "}
          <Link href="/panel/comercio" className="font-semibold underline">
            Cargalo en Mi comercio
          </Link>
          .
        </>
      ),
    });
  }
  if (!avisos.length) return null;
  return (
    <div className="mb-4 space-y-2">
      {avisos.map((a) => (
        <p
          key={a.clave}
          role={a.alerta ? "alert" : undefined}
          className={`rounded-xl border-l-4 px-3 py-2 text-sm ${a.alerta ? "border-[#c2410c] bg-[#c2410c]/10" : "border-naranja bg-naranja/10"}`}
        >
          {a.contenido}
        </p>
      ))}
    </div>
  );
}
