export type ResultadoCompartir = "compartido" | "copiado" | "error";

type Equipo = {
  tactil: boolean;
  share?: (d: { title: string; text: string; url: string }) => Promise<void>;
  copiar?: (t: string) => Promise<void>;
};

// En el celular abre el menú de compartir (WhatsApp, Instagram…). En la compu,
// o si ese menú falla, copia el enlace. Probado en compartir.test.ts.
export async function compartir(d: { titulo: string; texto: string; url: string }, equipo: Equipo): Promise<ResultadoCompartir> {
  if (equipo.tactil && equipo.share) {
    try {
      await equipo.share({ title: d.titulo, text: d.texto, url: d.url });
      return "compartido";
    } catch (e) {
      if ((e as Error)?.name === "AbortError") return "compartido"; // cerró el menú
    }
  }
  try {
    if (!equipo.copiar) return "error";
    await equipo.copiar(d.url);
    return "copiado";
  } catch {
    return "error";
  }
}
