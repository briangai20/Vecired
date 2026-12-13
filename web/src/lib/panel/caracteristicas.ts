// Características de un producto para filtrar en el mostrador: marca, talle,
// medida, color y material. Se toman de los datos cargados en la ficha y, si
// faltan, del nombre (por ejemplo "Comedero (19 x 7 CM)" → medida "19 x 7 cm",
// "Remera negra talle M" → color "Negro", talle "M").

export type Caracteristica = "marca" | "talle" | "medida" | "color" | "material";
export type Caracteristicas = Partial<Record<Caracteristica, string>>;

export const CARACTERISTICAS: { k: Caracteristica; t: string }[] = [
  { k: "marca", t: "Marca" },
  { k: "talle", t: "Talle" },
  { k: "medida", t: "Medida" },
  { k: "color", t: "Color" },
  { k: "material", t: "Material" },
];

type Producto = { nombre: string; marca?: string | null; medida?: string | null; color?: string | null; material?: string | null };

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const mayuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// Talles de ropa y calzado: letras (S, M, XL…) o números chicos (2, 38, 44).
const TALLE = /^(?:talle\s*:?\s*)?(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL|\d{1,2}(?:[.,]5)?|u|único|unico)$/i;

const UNIDADES = "mm|cm|mts?|metros?|m|ml|cc|lts?|litros?|l|grs?|g|kgs?|kilos?|kg|pulg(?:adas)?|\"|w|v|mah";
// Una o varias cifras separadas por "x" y una unidad: "20 cm", "19 x 7 CM", "1,5 L", "3/4\"".
const MEDIDA = new RegExp(`(\\d+(?:[.,/]\\d+)?(?:\\s*[x×]\\s*\\d+(?:[.,]\\d+)?)*)\\s*(${UNIDADES})(?![a-záéíóúñ])`, "i");
const TALLE_EN_NOMBRE = /\btalle\s*:?\s*([a-z0-9]{1,4})\b/i;
// Letras de talle sueltas en el nombre, en mayúscula (para no confundir con palabras).
const LETRA_TALLE = /(?:^|[\s(/-])(XXS|XS|S|M|L|XL|XXL|XXXL|[2-5]XL)(?=$|[\s),/-])/;

// Colores (en masculino; las formas femeninas y plurales se reconocen igual).
const COLORES: Record<string, string> = {
  negr: "Negro",
  blanc: "Blanco",
  roj: "Rojo",
  azul: "Azul",
  verde: "Verde",
  amarill: "Amarillo",
  ros: "Rosa",
  gris: "Gris",
  marron: "Marrón",
  beige: "Beige",
  violeta: "Violeta",
  lila: "Lila",
  naranja: "Naranja",
  celeste: "Celeste",
  bordo: "Bordó",
  dorad: "Dorado",
  platead: "Plateado",
  fucsia: "Fucsia",
  turquesa: "Turquesa",
  transparente: "Transparente",
  multicolor: "Multicolor",
};
const PALABRA_COLOR = new RegExp(`\\b(${Object.keys(COLORES).join("|")})(?:o|a|os|as|es|s)?\\b`, "i");

const MATERIALES: Record<string, string> = {
  algodon: "Algodón",
  cuero: "Cuero",
  plastico: "Plástico",
  metal: "Metal",
  madera: "Madera",
  acero: "Acero",
  vidrio: "Vidrio",
  goma: "Goma",
  silicona: "Silicona",
  lana: "Lana",
  poliester: "Poliéster",
  nylon: "Nylon",
  soga: "Soga",
  tela: "Tela",
  ceramica: "Cerámica",
  aluminio: "Aluminio",
  hierro: "Hierro",
  bronce: "Bronce",
  lycra: "Lycra",
  jean: "Jean",
};
const PALABRA_MATERIAL = new RegExp(`\\b(${Object.keys(MATERIALES).join("|")})\\b`, "i");

function normalizarMedida(cifras: string, unidad: string) {
  const u = unidad.toLowerCase().replace(/^mts?$|^metros?$/, "m").replace(/^lts?$|^litros?$/, "l").replace(/^grs?$/, "g").replace(/^kgs?$|^kilos?$/, "kg").replace(/^pulg(adas)?$/, "\"");
  const n = cifras.replace(/\s*[x×]\s*/g, " x ").trim();
  return u === "\"" ? `${n}"` : `${n} ${u}`;
}

const talleLimpio = (t: string) => {
  const v = t.trim();
  return /^u$|^[uú]nico$/i.test(v) ? "Único" : v.toUpperCase();
};

export function caracteristicas(p: Producto): Caracteristicas {
  const c: Caracteristicas = {};
  const nombre = p.nombre ?? "";
  const plano = sinTildes(nombre);

  const marca = p.marca?.trim();
  if (marca) c.marca = marca;

  // La ficha tiene un solo campo "Talle o medida": se separa según lo que tenga.
  const medida = p.medida?.trim();
  if (medida) {
    const t = medida.match(TALLE);
    if (t) c.talle = talleLimpio(t[1]);
    else {
      const m = medida.match(MEDIDA);
      c.medida = m ? normalizarMedida(m[1], m[2]) : medida;
    }
  }
  if (!c.talle) {
    // Sin las medidas, para que "1,5 L" no se lea como talle L.
    const sinMedidas = nombre.replace(new RegExp(MEDIDA.source, "gi"), " ");
    const t = sinMedidas.match(TALLE_EN_NOMBRE) ?? sinMedidas.match(LETRA_TALLE);
    if (t) c.talle = talleLimpio(t[1]);
  }
  if (!c.medida) {
    const m = nombre.match(MEDIDA);
    if (m) c.medida = normalizarMedida(m[1], m[2]);
  }

  const color = p.color?.trim();
  if (color) c.color = mayuscula(color);
  else {
    const m = plano.match(PALABRA_COLOR);
    if (m) c.color = COLORES[m[1].toLowerCase()];
  }

  const material = p.material?.trim();
  if (material) c.material = mayuscula(material);
  else {
    const m = plano.match(PALABRA_MATERIAL);
    if (m) c.material = MATERIALES[m[1].toLowerCase()];
  }
  return c;
}

// Orden de las opciones: talles de chico a grande, el resto alfabético (con números).
const ORDEN_TALLE = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "XXXL", "3XL", "4XL", "5XL", "ÚNICO"];
export function ordenarOpciones(k: Caracteristica, a: string, b: string) {
  if (k === "talle") {
    const ia = ORDEN_TALLE.indexOf(a.toUpperCase());
    const ib = ORDEN_TALLE.indexOf(b.toUpperCase());
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0 !== ib >= 0) return ia >= 0 ? -1 : 1;
  }
  return a.localeCompare(b, "es", { numeric: true });
}
