import type { CobroDeEncargo, ItemVenta, MedioPago } from "@/app/(sitio)/comerciante/acciones";

// Ventas cobradas sin internet: quedan guardadas en este equipo (localStorage)
// y se mandan solas cuando vuelve la conexión (ver components/gestion/pendientes.tsx).
// "dudosa": se cortó la conexión en medio del envío, así que puede que la venta
// sí haya llegado; antes de mandarla de nuevo se revisa que no esté registrada.

export type Pendiente = {
  id: string;
  comercio: number;
  items: ItemVenta[];
  medio: MedioPago;
  cliente: number | null;
  clienteNombre: string | null;
  lista?: number | null; // lista de precios con la que se cobró
  total: number;
  absorbido?: number; // lo que no se cobró: redondeo en efectivo o falta de cambio
  segundo?: { medio: MedioPago; monto: number } | null; // la parte que pagó con otro medio
  encargo?: CobroDeEncargo | null; // el pedido que se cobró con esta venta
  creada: string; // cuándo se cobró (ISO)
  dudosa: boolean;
  error?: string; // si el servidor la rechazó (se muestra y se puede descartar)
};

const CLAVE = "vecired-ventas-pendientes";
const VACIA: Pendiente[] = [];
let cache: { texto: string | null; lista: Pendiente[] } = { texto: null, lista: VACIA };

export function leerPendientes(): Pendiente[] {
  if (typeof window === "undefined") return VACIA;
  const texto = localStorage.getItem(CLAVE);
  // Misma lista mientras no cambie (para useSyncExternalStore).
  if (texto === cache.texto) return cache.lista;
  let lista: Pendiente[] = VACIA;
  try {
    const v = texto ? JSON.parse(texto) : [];
    lista = Array.isArray(v) ? v : VACIA;
  } catch {}
  cache = { texto, lista };
  return lista;
}

function guardar(lista: Pendiente[]) {
  if (lista.length) localStorage.setItem(CLAVE, JSON.stringify(lista));
  else localStorage.removeItem(CLAVE);
  window.dispatchEvent(new StorageEvent("storage", { key: CLAVE }));
}

export const sumarPendiente = (p: Pendiente) => guardar([...leerPendientes(), p]);
export const sacarPendiente = (id: string) => guardar(leerPendientes().filter((p) => p.id !== id));
export const marcarPendiente = (id: string, cambio: Partial<Pendiente>) => guardar(leerPendientes().map((p) => (p.id === id ? { ...p, ...cambio } : p)));

export function escucharPendientes(avisar: () => void) {
  const f = (e: StorageEvent) => (!e.key || e.key === CLAVE) && avisar();
  window.addEventListener("storage", f);
  return () => window.removeEventListener("storage", f);
}

// Un id que no se repite (crypto.randomUUID no está en páginas sin https).
export const idPendiente = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

// ¿El error es por falta de conexión (y no porque el servidor la rechazó)?
export const esFaltaDeConexion = (e: unknown) => (typeof navigator !== "undefined" && !navigator.onLine) || e instanceof TypeError || /fetch|network|conexi/i.test(String((e as Error)?.message ?? e));
