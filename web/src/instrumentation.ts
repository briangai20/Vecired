import type { Instrumentation } from "next";

export function register() {}

// Errores del servidor (páginas, acciones y rutas): mandan un aviso por mail.
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err instanceof Error ? err : new Error(String(err));
  const digest = typeof err === "object" && err !== null && "digest" in err ? String((err as { digest: unknown }).digest) : "";
  // Redirecciones y "no encontrado" no son errores.
  if (digest.startsWith("NEXT_")) return;
  const { avisarError } = await import("@/lib/aviso-error");
  await avisarError({
    donde: "servidor",
    mensaje: e.message,
    // Sin lo que va después del "?": puede tener lo que alguien buscó.
    pagina: `${request.method} ${request.path.split("?")[0]}`,
    detalle: [`Tipo: ${context.routeType} · ${context.routePath}`, digest && `Código: ${digest}`, e.stack].filter(Boolean).join("\n"),
  });
};
