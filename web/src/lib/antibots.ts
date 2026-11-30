import "server-only";

// Revisa lo que manda <Antibots /> (components/antibots.tsx). Devuelve un
// mensaje de error si parece un programa y no una persona, o null si está bien.
//   NEXT_PUBLIC_TURNSTILE_SITE_KEY + TURNSTILE_SECRET_KEY  (opcionales) activan
//   el control de Cloudflare Turnstile. Sin ellas, quedan los otros controles.

const POR_HORA = 5; // cuentas nuevas por conexión (IP) y por hora, en cada servidor
const altas = new Map<string, number[]>();

export async function revisarAntibots(datos: FormData, ip: string | null): Promise<string | null> {
  // 1. El campo escondido: una persona no lo ve ni lo completa.
  if (String(datos.get("sitio_web") ?? "").trim()) return "No pudimos crear la cuenta. Probá de nuevo.";

  // 2. Demasiado rápido para una persona.
  const abierto = Number(datos.get("abierto_en"));
  if (abierto && Date.now() - abierto < 3000) return "Esperá unos segundos y tocá “Crear cuenta” de nuevo.";

  // 3. Muchas cuentas seguidas desde la misma conexión.
  if (ip) {
    const ahora = Date.now();
    const recientes = (altas.get(ip) ?? []).filter((t) => ahora - t < 3_600_000);
    if (recientes.length >= POR_HORA) return "Se crearon muchas cuentas desde esta conexión. Probá de nuevo en una hora.";
    recientes.push(ahora);
    altas.set(ip, recientes);
    if (altas.size > 5000) altas.clear();
  }

  // 4. Cloudflare Turnstile, si está configurado.
  const secreto = process.env.TURNSTILE_SECRET_KEY;
  if (secreto && process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) {
    const token = String(datos.get("cf-turnstile-response") ?? "");
    if (!token) return "Tocá la casilla de verificación antes de crear la cuenta.";
    try {
      const cuerpo = new URLSearchParams({ secret: secreto, response: token, ...(ip ? { remoteip: ip } : {}) });
      const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: cuerpo });
      const res = (await r.json()) as { success?: boolean };
      if (!res.success) return "No pudimos verificar que seas una persona. Recargá la página y probá de nuevo.";
    } catch {
      // Si Cloudflare no responde, no le cerramos la puerta a una persona real.
    }
  }
  return null;
}
