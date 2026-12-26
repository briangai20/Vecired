// Manda al servidor un error que pasó en el navegador, para que llegue el aviso
// por mail. Como mucho 3 por página abierta, y nunca rompe nada si falla.
let enviados = 0;
const vistos = new Set<string>();

// Lo que no es una falla de VeciRed: extensiones del navegador, scripts ajenos y
// navegadores sin WebGL2 (no pueden dibujar el mapa; ahí se muestra un mensaje).
export function esRuido(texto: string) {
  return /ResizeObserver loop|Script error\.?$|chrome-extension|moz-extension|WebGL2 is required/i.test(texto);
}

export function reportarError(error: unknown, extra?: string) {
  try {
    if (process.env.NODE_ENV !== "production" || enviados >= 3) return;
    const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Error sin mensaje");
    // Los errores del servidor ya se avisan desde el servidor.
    if ("digest" in e && e.digest) return;
    const mensaje = e.message || "Error sin mensaje";
    if (esRuido(mensaje + (e.stack ?? ""))) return;
    if (vistos.has(mensaje)) return;
    vistos.add(mensaje);
    enviados++;
    const cuerpo = JSON.stringify({
      mensaje,
      pagina: location.pathname,
      detalle: [extra, e.stack].filter(Boolean).join("\n").slice(0, 3000),
    });
    if (!navigator.sendBeacon?.("/api/errores", new Blob([cuerpo], { type: "application/json" }))) {
      void fetch("/api/errores", { method: "POST", body: cuerpo, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {}
}
