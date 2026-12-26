// El generador de imágenes (next/og) solo dibuja PNG o JPG: cualquier otra cosa, o si tarda, va sin logo.
export async function imagenSegura(url: string | null | undefined) {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(4000) });
    const tipo = r.headers.get("content-type") ?? "";
    if (!r.ok || !/^image\/(png|jpe?g)$/.test(tipo)) return null;
    const datos = await r.arrayBuffer();
    if (datos.byteLength > 1_500_000) return null;
    return `data:${tipo};base64,${Buffer.from(datos).toString("base64")}`;
  } catch {
    return null;
  }
}
