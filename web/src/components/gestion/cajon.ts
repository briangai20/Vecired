import { anotarCajon } from "@/app/panel/turno-acciones";
import { abrirCajon } from "@/lib/panel/impresora";
import { esFaltaDeConexion } from "@/lib/panel/ventas-pendientes";

// Abrir el cajón sin una venta: primero queda en el registro quién fue. Sin
// internet no se puede anotar: con turnos por cajero no se abre (queda la llave);
// sin turnos se abre igual.
export async function abrirCajonSinVenta(conCodigo: (f: () => ReturnType<typeof anotarCajon>) => ReturnType<typeof anotarCajon>, conTurnos: boolean): Promise<{ error?: string }> {
  try {
    const r = await conCodigo(anotarCajon);
    if (r.error) return { error: r.error };
  } catch (e) {
    if (!esFaltaDeConexion(e)) return { error: "No pudimos abrir el cajón. Probá de nuevo." };
    if (conTurnos) return { error: "Sin internet no podemos anotar quién abre el cajón: usá la llave." };
  }
  return abrirCajon();
}
