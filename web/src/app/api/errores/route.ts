import { avisarError } from "@/lib/aviso-error";

// Los errores que pasan en el navegador de alguien llegan acá y se avisan por
// mail (con el mismo límite que los del servidor).
export async function POST(req: Request) {
  // Solo desde la propia página.
  const origen = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origen || !host || new URL(origen).host !== host) return new Response(null, { status: 403 });
  try {
    const d = (await req.json()) as { mensaje?: unknown; pagina?: unknown; detalle?: unknown };
    const texto = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : undefined);
    await avisarError({
      donde: "navegador",
      mensaje: texto(d.mensaje, 500) ?? "Error sin mensaje",
      pagina: texto(d.pagina, 200)?.split("?")[0],
      detalle: texto(d.detalle, 3000),
      navegador: req.headers.get("user-agent")?.slice(0, 200) ?? undefined,
    });
  } catch {}
  return new Response(null, { status: 204 });
}
