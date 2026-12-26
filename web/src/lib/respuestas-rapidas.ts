// Frases listas para que el comercio conteste en los mensajes de una reserva.
// Tocarlas solo las escribe: se pueden cambiar y se mandan con "Enviar".
export type RespuestaRapida = { boton: string; texto: string };

const PENDIENTE: RespuestaRapida[] = [
  { boton: "Ya te confirmo", texto: "¡Hola! Estoy revisando el stock y te confirmo enseguida." },
  { boton: "¿Para cuándo?", texto: "¡Hola! ¿Para cuándo lo necesitás?" },
  { boton: "No me alcanza", texto: "No me queda toda esa cantidad. ¿Te sirve menos?" },
  { boton: "Hoy cerramos antes", texto: "Hoy cerramos antes. ¿Podés pasar mañana?" },
];

const ACEPTADA: RespuestaRapida[] = [
  { boton: "Ya está separado", texto: "¡Hola! Tu reserva ya está separada. Te esperamos." },
  { boton: "¿A qué hora venís?", texto: "¡Hola! ¿A qué hora pasás a retirar?" },
  { boton: "Traé el código", texto: "Acordate de traer el código de retiro: está en Mis reservas." },
  { boton: "Hoy cerramos antes", texto: "Hoy cerramos antes. ¿Podés pasar mañana?" },
];

export const respuestasPara = (aceptada: boolean) => (aceptada ? ACEPTADA : PENDIENTE);

// Lo que queda en el campo al tocar una frase: reemplaza a otra frase sin
// cambios, pero nunca borra algo que la persona haya escrito.
export function conRespuesta(actual: string, elegida: string, opciones: RespuestaRapida[]) {
  const t = actual.trim();
  if (!t || opciones.some((o) => o.texto === t)) return elegida;
  return t.includes(elegida) ? actual : `${t} ${elegida}`.slice(0, 1000);
}

// --- Frases que escribe cada comercio ---
export const MAX_FRASES = 10;
export const MAX_LETRAS = 300;

/** Sin vacías ni repetidas, con los espacios de más afuera y dentro del máximo. */
export const limpiarFrases = (frases: unknown[]) =>
  [...new Set(frases.filter((f): f is string => typeof f === "string").map((f) => f.replace(/\s+/g, " ").trim().slice(0, MAX_LETRAS).trim()).filter(Boolean))].slice(0, MAX_FRASES);

/** El botón muestra el comienzo, cortado entre palabras. */
export function botonDe(frase: string, largo = 28) {
  if (frase.length <= largo) return frase;
  const corte = frase.slice(0, largo + 1).lastIndexOf(" ");
  return `${frase.slice(0, corte > 10 ? corte : largo).replace(/[\s,;:.]+$/, "")}…`;
}
export const frasesComoRespuestas = (frases: string[]): RespuestaRapida[] => frases.map((texto) => ({ boton: botonDe(texto), texto }));
