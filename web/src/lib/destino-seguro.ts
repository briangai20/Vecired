// A dónde se puede mandar a alguien después de ingresar o de confirmar el mail:
// solo a una página de VeciRed. Bloquea los enlaces armados para llevar a otro
// sitio ("//otro.com", "/\otro.com", con espacios o caracteres invisibles),
// que se usan para robar datos con una página que imita a VeciRed.
const PROHIBIDOS = /[\\\s\x00-\x1f\x7f]/;

export function destinoSeguro(valor: unknown): string {
  const s = typeof valor === "string" ? valor : "";
  if (!s.startsWith("/") || s.startsWith("//") || PROHIBIDOS.test(s)) return "/";
  // Por las dudas: que el resultado siga siendo de VeciRed.
  try {
    const u = new URL(s, "https://vecired.com.ar");
    return u.origin === "https://vecired.com.ar" ? `${u.pathname}${u.search}${u.hash}` : "/";
  } catch {
    return "/";
  }
}
