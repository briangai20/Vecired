// Manda al servidor un error que pasó en el navegador, para que llegue el aviso
// por mail. Como mucho 3 por página abierta, y nunca rompe nada si falla.
let enviados = 0;
const vistos = new Set<string>();

export function reportarError(error: unknown, extra?: string) {
  try {
    if (process.env.NODE_ENV !== "production" || enviados >= 3) return;
    const e = error instanceof Error ? error : new Error(typeof error === "string" ? error : "Error sin mensaje");
    // Los errores del servidor ya se avisan desde el servidor.
    if ("digest" in e && e.digest) return;
    const mensaje = e.message || "Error sin mensaje";
    // Ruido de extensiones del navegador o de scripts ajenos.
    if (/ResizeObserver loop|Script error\.?$|chrome-extension|moz-extension/i.test(mensaje + (e.stack ?? ""))) return;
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
