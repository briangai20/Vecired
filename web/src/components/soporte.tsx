import { MAIL_CONTACTO, WHATSAPP_SOPORTE } from "@/lib/legal";
import { enlaceWhatsapp } from "@/lib/whatsapp";

/** Enlace al WhatsApp de soporte, o null mientras no haya un número cargado (lib/legal.ts). */
export const enlaceSoporte = (mensaje: string) => enlaceWhatsapp(WHATSAPP_SOPORTE, mensaje);

/** Para hablar con una persona, al final de la ayuda del panel. */
export function Soporte({ comercio }: { comercio: { id: number; nombre: string } }) {
  const wa = enlaceSoporte(`Hola, soy de ${comercio.nombre} (comercio ${comercio.id}). Necesito ayuda con: `);
  return (
    <section className="caja mt-5 p-4 sm:p-5">
      <h2 className="text-base font-bold">¿No encontraste lo que buscabas?</h2>
      <p className="mt-1 text-sm text-marino/70">Contanos qué querés hacer y en qué pantalla estás. Si podés, mandanos una captura. Nunca te vamos a pedir tu contraseña ni tus códigos.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {wa ? (
          <a href={wa} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#25d366] px-4 py-2.5 text-sm font-bold text-marino hover:bg-[#1ebe5a]">
            Escribir por WhatsApp
          </a>
        ) : null}
        <a href={`mailto:${MAIL_CONTACTO}?subject=${encodeURIComponent(`Ayuda: ${comercio.nombre} (comercio ${comercio.id})`)}`} className="rounded-xl border border-marino/20 px-4 py-2.5 text-sm font-semibold break-all hover:bg-marino/5">
          Escribir a {MAIL_CONTACTO}
        </a>
      </div>
    </section>
  );
}
