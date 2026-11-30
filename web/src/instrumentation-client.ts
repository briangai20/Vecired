import { reportarError } from "@/lib/reportar-error";

// Errores que se escapan en el navegador (por ejemplo, al tocar un botón):
// se avisan por mail. Los que caen en una pantalla de error los avisa error.tsx.
try {
  window.addEventListener("error", (e) => reportarError(e.error ?? e.message, "Error suelto en la página"));
  window.addEventListener("unhandledrejection", (e) => reportarError(e.reason, "Promesa sin respuesta"));
} catch {}
