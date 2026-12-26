// En el celular abre el menú de compartir (guardar en Archivos, mandar por
// WhatsApp, imprimir); en la compu lo baja.
export const guardarPDF = (bytes: Uint8Array<ArrayBuffer>, nombre: string) => guardarArchivo(new File([bytes], `${nombre}.pdf`, { type: "application/pdf" }), nombre);

export async function guardarArchivo(archivo: File, nombre = archivo.name) {
  const tactil = window.matchMedia("(pointer: coarse)").matches;
  if (tactil && navigator.canShare?.({ files: [archivo] })) {
    try {
      return await navigator.share({ files: [archivo], title: nombre });
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // cerró el menú
    }
  }
  const url = URL.createObjectURL(archivo);
  const a = document.createElement("a");
  a.href = url;
  a.download = archivo.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
