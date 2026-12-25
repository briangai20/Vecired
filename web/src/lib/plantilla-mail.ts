// La forma de los mails de VeciRed (los manda lib/avisos.ts).
// Sin nada del servidor, para poder probar los textos (plantilla-mail.test.ts).

export const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// Sobrio a propósito (fondo blanco, enlace en vez de botón): con aspecto de
// publicidad, Gmail los mandaba a Promociones.
export function plantilla(titulo: string, cuerpo: string, boton: { texto: string; url: string }) {
  return `<div style="font-family:Arial,sans-serif;background:#fff;color:#14213D;max-width:560px;padding:8px">
  <p style="margin:0;font-size:14px;font-weight:bold">Veci<span style="color:#D9480F">Red</span></p>
  <h1 style="font-size:17px;margin:16px 0 8px">${titulo}</h1>
  <div style="font-size:15px;line-height:1.5">${cuerpo}</div>
  <p style="font-size:15px;margin:16px 0"><a href="${boton.url}" style="color:#C2410C;font-weight:bold">${boton.texto}</a></p>
</div>`;
}

// El mismo mail en texto simple, que va junto con el diseño.
export function textoSimple(html: string) {
  return html
    .replace(/\s*\n\s*/g, "")
    .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, "$2: $1")
    .replace(/<br\s*\/?>/g, "\n")
    .replace(/<\/(p|h1|div)>/g, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const PERMISOS: Record<string, string> = { productos: "productos y stock", numeros: "números y estadísticas", comercio: "datos del comercio" };

// Lo mismo que el mail de abajo, para mandarlo por WhatsApp.
export function mensajeInvitacion(d: { sitio: string; email: string; comercio: string; rol: "encargado" | "empleado"; yaTieneCuenta: boolean }) {
  return [
    `¡Hola! Te sumé como ${d.rol} de ${d.comercio} en VeciRed.`,
    d.yaTieneCuenta ? "Entrá con tu cuenta de siempre y vas a ver el panel del comercio:" : `Para entrar, creá tu cuenta con este mismo mail (${d.email}). Apenas la crees, quedás en el equipo:`,
    d.yaTieneCuenta ? `${d.sitio}/ingresar?siguiente=/panel` : `${d.sitio}/ingresar?modo=crear&siguiente=/panel`,
  ].join("\n");
}

// El mail que le llega a quien sumaron al equipo de un comercio.
export function mailInvitacion(d: { sitio: string; email: string; comercio: string; quien: string | null; rol: "encargado" | "empleado"; permisos: string[]; yaTieneCuenta: boolean }) {
  const asunto = `Te sumaron al equipo de ${d.comercio} en VeciRed`;
  const quien = d.quien ? `<b>${esc(d.quien)}</b>` : "El dueño";
  const rol = d.rol === "encargado" ? "encargado" : "empleado";
  const extra = d.permisos.map((p) => PERMISOS[p]).filter(Boolean);
  const puede =
    d.rol === "encargado"
      ? "Vas a poder vender en el mostrador, atender las reservas, manejar los productos y el stock, y te van a llegar los avisos del comercio."
      : "Vas a poder vender en el mostrador y atender las reservas.";
  const cuerpo = [
    `<p>${quien} te sumó como <b>${rol}</b> de <b>${esc(d.comercio)}</b> en VeciRed, la red de comercios del barrio.</p>`,
    `<p>${puede}${extra.length ? ` También: ${esc(extra.join(", "))}.` : ""}</p>`,
    d.yaTieneCuenta
      ? `<p>Entrá con tu cuenta de siempre y vas a ver el panel del comercio.</p>`
      : `<p>Para entrar, creá tu cuenta en VeciRed con <b>este mismo mail</b> (${esc(d.email)}). Apenas la crees, quedás en el equipo.</p>`,
    `<p style="font-size:12px;color:#56607A">Si no conocés a este comercio, ignorá este mail: sin tu cuenta no pasa nada.</p>`,
  ].join("");
  const boton = d.yaTieneCuenta
    ? { texto: "Abrir el panel", url: `${d.sitio}/ingresar?siguiente=/panel` }
    : { texto: "Crear mi cuenta", url: `${d.sitio}/ingresar?modo=crear&siguiente=/panel` };
  return { asunto, html: plantilla(esc(asunto), cuerpo, boton) };
}
