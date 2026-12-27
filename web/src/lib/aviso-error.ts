import "server-only";
import { MAIL_CONTACTO } from "./legal";

// Aviso por mail cuando algo falla en VeciRed (en el servidor o en el
// navegador de alguien). Usa Resend, igual que los avisos de reservas.
//   RESEND_API_KEY  clave de Resend (ya está en Vercel)
//   MAIL_ERRORES    opcional: a dónde mandar los avisos (si no, a contacto@)
// Para no llenar la casilla ni gastar el cupo de mails: el mismo error se
// avisa como mucho una vez cada 30 minutos, y en total hasta 15 avisos por hora
// (por cada servidor que esté corriendo).

const MISMO_ERROR_MS = 30 * 60_000;
const MAX_POR_HORA = 15;
const ultimos = new Map<string, number>();
let enLaHora: number[] = [];

const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// Nunca mandar claves por mail, aunque vengan dentro del mensaje de error.
const sinClaves = (t: string) => t.replace(/(sb_secret_|sb_publishable_|re_|eyJ)[A-Za-z0-9._-]{8,}/g, "[clave oculta]");

// Ni el enlace del contador, que es la llave de su carpeta.
const sinEnlaces = (t: string) => t.replace(/(\/contador\/)[\w-]{20,}/g, "$1[oculto]");

export type DatosError = {
  donde: "servidor" | "navegador";
  mensaje: string;
  pagina?: string;
  detalle?: string; // pila de llamadas, tipo de pedido, etc.
  navegador?: string;
};

export async function avisarError(e: DatosError) {
  // En la compu de desarrollo solo se muestra en la consola.
  if (process.env.NODE_ENV !== "production") return;
  const clave = process.env.RESEND_API_KEY;
  if (!clave) return;

  e = { ...e, mensaje: sinEnlaces(e.mensaje ?? ""), pagina: e.pagina && sinEnlaces(e.pagina), detalle: e.detalle && sinEnlaces(e.detalle) };
  const mensaje = sinClaves(e.mensaje || "Error sin mensaje").slice(0, 500);
  const firma = `${e.donde}|${e.pagina ?? ""}|${mensaje.slice(0, 160)}`;
  const ahora = Date.now();
  if (ahora - (ultimos.get(firma) ?? 0) < MISMO_ERROR_MS) return;
  enLaHora = enLaHora.filter((t) => ahora - t < 3_600_000);
  if (enLaHora.length >= MAX_POR_HORA) return;
  ultimos.set(firma, ahora);
  enLaHora.push(ahora);
  if (ultimos.size > 500) ultimos.clear();

  const filas = [
    ["Dónde", e.donde === "servidor" ? "En el servidor" : "En el navegador de un usuario"],
    ["Página", e.pagina ?? "—"],
    ["Cuándo", new Date(ahora).toLocaleString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })],
    ["Navegador", e.navegador ?? "—"],
  ];
  const html = `<div style="font-family:Arial,sans-serif;color:#14213d">
  <h2 style="margin:0 0 8px">⚠️ Hubo un error en VeciRed</h2>
  <p style="margin:0 0 12px;font-size:15px"><b>${esc(mensaje)}</b></p>
  <table style="font-size:13px;border-collapse:collapse">${filas
    .map(([k, v]) => `<tr><td style="padding:2px 12px 2px 0;color:#555">${k}</td><td>${esc(v)}</td></tr>`)
    .join("")}</table>
  ${e.detalle ? `<pre style="margin-top:12px;font-size:11px;background:#f4f4f4;padding:8px;white-space:pre-wrap">${esc(sinClaves(e.detalle).slice(0, 3000))}</pre>` : ""}
  <p style="font-size:12px;color:#777;margin-top:12px">Si el mismo error sigue pasando, no te llega otro aviso hasta dentro de 30 minutos.</p>
</div>`;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${clave}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.MAIL_REMITENTE || "VeciRed <onboarding@resend.dev>",
        to: [process.env.MAIL_ERRORES || MAIL_CONTACTO],
        subject: `⚠️ Error en VeciRed: ${mensaje.slice(0, 80)}`,
        html,
      }),
    });
    if (!r.ok) console.error(`[aviso-error] Resend respondió ${r.status}`);
  } catch {
    // Si no se puede avisar, no hay que romper nada más.
  }
}
