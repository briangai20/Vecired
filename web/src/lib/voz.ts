// Buscar hablando: lo hace el navegador (Chrome, Edge, Safari y casi todos los
// celulares). Lo que se dice no pasa por VeciRed: el navegador devuelve el texto.

export type Reconocedor = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

type Ventana = { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };

/** El reconocedor del navegador, o null si no tiene (por ejemplo, Firefox). */
export function claseReconocedor() {
  if (typeof window === "undefined") return null;
  const v = window as unknown as Ventana;
  return v.SpeechRecognition ?? v.webkitSpeechRecognition ?? null;
}

/** Algunos navegadores terminan la frase con punto: "Collar rojo." → "Collar rojo". */
export const limpiarDictado = (t: string) => t.replace(/\s+/g, " ").replace(/^[\s¿¡]+|[\s.,;:!?…]+$/g, "");

/** Qué decirle a la persona según lo que falló. Null: lo cortó ella, no hace falta. */
export function mensajeDeVoz(error: string) {
  if (error === "aborted") return null;
  if (error === "no-speech") return "No escuchamos nada. Tocá el micrófono y probá de nuevo.";
  if (error === "not-allowed") return "El micrófono está bloqueado. Permitilo para VeciRed en los permisos del navegador.";
  if (error === "audio-capture") return "No encontramos un micrófono en este dispositivo.";
  if (error === "network") return "Para buscar hablando hace falta conexión. Probá de nuevo o escribilo.";
  return "En este navegador no se puede buscar hablando. Escribilo en el buscador.";
}
