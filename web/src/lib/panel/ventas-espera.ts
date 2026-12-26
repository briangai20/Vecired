// Ventas en espera del mostrador: el cliente fue a buscar algo y se atiende al
// siguiente. Quedan guardadas en este equipo (localStorage), no en la base: no
// son ventas todavía y no tocan el stock. Se borran solas al otro día.

export type LineaEspera = { producto: number | null; nombre: string; cantidad: number; precio: number; etiquetas?: string[] };
export type VentaEspera = {
  id: string;
  comercio: number;
  desde: string; // cuándo se dejó en espera (ISO)
  lineas: LineaEspera[];
  total: number;
  cliente: number | null;
  clienteNombre: string | null;
  lista: number | null; // lista de precios
};

export const MAX_ESPERA = 8;
const DURA = 16 * 3_600_000; // lo que dura una jornada larga
const CLAVE = "vecired-ventas-espera";
const VACIA: VentaEspera[] = [];
let cache: { texto: string | null; lista: VentaEspera[] } = { texto: null, lista: VACIA };

const sirve = (v: unknown): v is VentaEspera => {
  const x = v as VentaEspera | null;
  return !!x && typeof x.id === "string" && typeof x.comercio === "number" && typeof x.desde === "string" && Array.isArray(x.lineas) && x.lineas.length > 0;
};

/** Lo guardado, sin lo roto ni lo que quedó de otro día. */
export function limpiarEspera(texto: string | null, ahora: number): VentaEspera[] {
  try {
    const v: unknown = texto ? JSON.parse(texto) : [];
    return Array.isArray(v) ? v.filter(sirve).filter((x) => ahora - new Date(x.desde).getTime() < DURA) : VACIA;
  } catch {
    return VACIA;
  }
}

export function leerEspera(): VentaEspera[] {
  if (typeof window === "undefined") return VACIA;
  let texto: string | null = null;
  try {
    texto = localStorage.getItem(CLAVE);
  } catch {}
  // Misma lista mientras no cambie (para useSyncExternalStore).
  if (texto !== cache.texto) cache = { texto, lista: limpiarEspera(texto, Date.now()) };
  return cache.lista;
}
export const esperaServidor = () => VACIA;

// false: el navegador no deja guardar (la venta no se toca).
function guardar(lista: VentaEspera[]) {
  try {
    if (lista.length) localStorage.setItem(CLAVE, JSON.stringify(lista));
    else localStorage.removeItem(CLAVE);
  } catch {
    return false;
  }
  window.dispatchEvent(new StorageEvent("storage", { key: CLAVE }));
  return true;
}
// Se vuelve a mirar la hora: lo de ayer se va aunque la pantalla haya quedado abierta.
const vigentes = () => limpiarEspera(JSON.stringify(leerEspera()), Date.now());
export const dejarEnEspera = (v: VentaEspera) => guardar([...vigentes(), v]);
export const sacarDeEspera = (id: string) => guardar(vigentes().filter((v) => v.id !== id));
/** Retomar una y dejar la actual en su lugar, de una sola vez. */
export const cambiarEspera = (id: string, actual: VentaEspera | null) => guardar([...vigentes().filter((v) => v.id !== id), ...(actual ? [actual] : [])]);

export function escucharEspera(avisar: () => void) {
  const f = (e: StorageEvent) => (!e.key || e.key === CLAVE) && avisar();
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
}
