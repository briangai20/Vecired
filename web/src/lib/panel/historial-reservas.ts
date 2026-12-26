import { buscarCorrigiendo } from "@/lib/busqueda";

// Una reserva terminada, como se ve en el historial del panel.
export type ReservaVieja = { id: number; producto: string; cantidad: number; cliente: string; estado: string; total: number | null; creada: string; nota: string | null };

/** Cuántas terminadas se traen, como mucho, para buscar entre ellas. */
export const MAX_HISTORIAL = 1000;

// Por cliente y producto, sin que importen los acentos, el orden ni los errores de tipeo.
export const buscarReservas = (lista: ReservaVieja[], q: string) => (q.trim() ? buscarCorrigiendo(lista, (r) => `${r.cliente} ${r.producto}`, q) : { lista, aprox: false, corregida: null });
