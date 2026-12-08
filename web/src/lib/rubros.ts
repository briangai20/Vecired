// Ícono para cada rubro en los accesos de la portada. Se busca por palabra
// clave sin acentos, así "Ferretería" y "ferreteria industrial" dan lo mismo.
const ICONOS: [string, string][] = [
  ["ferret", "🔧"],
  ["herraj", "🔩"],
  ["merceri", "🧵"],
  ["mascot", "🐾"],
  ["veterinari", "🐾"],
  ["kiosc", "🍬"],
  ["librer", "📚"],
  ["almacen", "🛒"],
  ["verduler", "🥕"],
  ["carnicer", "🥩"],
  ["panader", "🥖"],
  ["farmac", "💊"],
  ["perfumer", "🧴"],
  ["ropa", "👕"],
  ["indumentari", "👕"],
  ["calzad", "👟"],
  ["zapater", "👟"],
  ["jugueter", "🧸"],
  ["electr", "💡"],
  ["pintur", "🎨"],
  ["bazar", "🍽️"],
  ["vivero", "🌱"],
  ["jardin", "🌱"],
  ["bicicle", "🚲"],
  ["tecnolog", "💻"],
  ["celular", "📱"],
  ["optica", "👓"],
  ["regaler", "🎁"],
];

export const sinAcentos = (v: string) =>
  v
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");

export function iconoRubro(rubro: string) {
  const r = sinAcentos(rubro);
  return ICONOS.find(([clave]) => r.includes(clave))?.[1] ?? "🏪";
}

// Para agrupar rubros escritos distinto: sin mayúsculas, acentos, espacios de
// más ni plural ("MASCOTAS", "Mascota" → "mascota"; "Herrajes" → "herraje").
export function claveRubro(rubro: string) {
  const k = sinAcentos(rubro.trim().replace(/\s+/g, " "));
  if (k.length > 4 && /[rlndz]es$/.test(k)) return k.slice(0, -2); // "flores" → "flor"
  return k.length > 3 && k.endsWith("s") ? k.slice(0, -1) : k; // "mascotas" → "mascota"
}

// "FERRETERÍA" o "ferretería" → "Ferretería".
export const nombreRubro = (rubro: string) => {
  const t = rubro.trim().toLowerCase();
  return t.charAt(0).toUpperCase() + t.slice(1);
};
