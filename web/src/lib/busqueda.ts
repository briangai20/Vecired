// Búsqueda que perdona errores de tipeo: "tornilo", "martiyo" o "alimento
// perro" encuentran "Tornillo", "Martillo" y "Alimento para perros". Se usa en
// la portada (servidor) y en el catálogo de cada comercio (navegador), sin
// tocar la base: compara palabra por palabra contra los productos que hay.

// Minúsculas, sin acentos y solo letras y números.
export function normalizar(t: string) {
  return t
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Palabras que no cambian lo que se busca ("alimento para perro").
const RELLENO = new Set(["de", "del", "la", "las", "el", "los", "lo", "para", "con", "y", "e", "o", "en", "un", "una", "unos", "unas", "por", "al", "a"]);

// Una palabra sin plural: "mascotas" → "mascota", "flores" → "flor". Como lo
// que queda está dentro de la palabra en plural, buscar así encuentra las dos
// formas. Es la misma regla que public.singular en la base
// (supabase/41_busqueda_plural.sql): si se cambia una, cambiar la otra.
export function singular(w: string) {
  if (w.length > 4 && /[rlndz]es$/.test(w)) return w.slice(0, -2);
  return w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w;
}

/**
 * Las palabras que importan de lo que se escribió (si son todas de relleno,
 * quedan todas), sin plural: "mascotas" encuentra también "Mascota".
 */
export function palabrasBuscadas(t: string) {
  const todas = normalizar(t).split(" ").filter(Boolean);
  const utiles = todas.filter((p) => !RELLENO.has(p));
  return (utiles.length ? utiles : todas).map(singular);
}

export const palabrasDe = (t: string) => normalizar(t).split(" ").filter(Boolean);

// Cuántas letras se pueden errar según el largo de la palabra.
const tolerancia = (n: number) => (n <= 3 ? 0 : n <= 5 ? 1 : 2);

// Distancia entre dos palabras: letras de más, de menos, cambiadas o dadas vuelta.
export function distancia(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + costo);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

// Cómo suena una palabra (ya normalizada) acá: "kaja" y "caja", "sepiyo" y
// "cepillo", "bela" y "vela" o "ueco" y "hueco" suenan igual.
const sonidos = new Map<string, string>();
export function sonido(w: string) {
  let s = sonidos.get(w);
  if (s !== undefined) return s;
  s = w
    .replace(/ph/g, "f")
    .replace(/[cs]h/g, "X")
    .replace(/h/g, "")
    .replace(/qu(?=[ei])|q/g, "k")
    .replace(/c(?=[ei])|z/g, "s")
    .replace(/c/g, "k")
    .replace(/g(?=[ei])/g, "j")
    .replace(/gu(?=[ei])/g, "g")
    .replace(/v/g, "b")
    .replace(/n(?=[pb])/g, "m")
    .replace(/ll/g, "y")
    .replace(/([a-zA-Z])\1+/g, "$1");
  if (sonidos.size > 20_000) sonidos.clear();
  sonidos.set(w, s);
  return s;
}

// ¿Suenan igual (0), casi igual (1, solo en palabras largas) o distinto (null)?
function suenaComo(buscada: string, palabra: string) {
  if (buscada.length < 3 || /\d/.test(buscada) || /\d/.test(palabra)) return null;
  const a = sonido(buscada);
  const b = sonido(palabra);
  if (a === b || a === sonido(singular(palabra))) return 0;
  return a.length >= 5 && b.length >= 5 && Math.abs(a.length - b.length) <= 1 && distancia(a, b) <= 1 ? 1 : null;
}

/**
 * Otras formas de escribir una palabra que suenan parecido ("uezo" → "hueso",
 * "huezo"…), para pedirle a la base, que compara letras y no sonidos.
 */
export function grafias(palabra: string) {
  const w = normalizar(palabra);
  if (w.length < 3 || /[\d ]/.test(w)) return [w];
  let formas = [w.replace(/k(?=[ei])/g, "qu").replace(/k/g, "c").replace(/n(?=[pbv])/g, "m"), w];
  const sumar = (...cambios: ((x: string) => string)[]) => (formas = [...new Set(formas.flatMap((x) => [x, ...cambios.map((c) => c(x))]))]);
  const conS = (x: string) => x.replace(/c(?=[ei])|z/g, "s");
  sumar(conS, (x) => conS(x).replace(/s(?=[ei])/g, "c"), (x) => conS(x).replace(/s/g, "z"));
  sumar((x) => x.replace(/[bv]/g, (l) => (l === "b" ? "v" : "b")));
  sumar((x) => (x.includes("ll") ? x.replace(/ll/g, "y") : x.replace(/y(?=[aeiou])/g, "ll")));
  sumar((x) => x.replace(/([aeiou])l(?=[aeiou])/, "$1ll")); // "kolar" → "collar"
  sumar((x) => (/g[ei]/.test(x) ? x.replace(/g(?=[ei])/g, "j") : x.replace(/j(?=[ei])/g, "g")));
  sumar((x) => (x.startsWith("h") ? x.slice(1) : /^[aeiou]/.test(x) ? `h${x}` : x));
  return formas.slice(0, 48);
}

// ¿La palabra buscada es (casi) esta palabra del producto? También vale si la
// está escribiendo a medias ("tornil" → "tornillo"), con o sin error.
function seParece(buscada: string, palabra: string) {
  if (palabra.includes(buscada) || suenaComo(buscada, palabra) !== null) return true;
  const tol = tolerancia(buscada.length);
  if (!tol) return false;
  if (Math.abs(palabra.length - buscada.length) <= tol && distancia(buscada, palabra) <= tol) return true;
  if (buscada.length < 5 || palabra.length <= buscada.length) return false;
  return distancia(buscada, palabra.slice(0, buscada.length)) <= 1 || sonido(palabra).startsWith(sonido(buscada));
}

/**
 * La base corrige con poca exigencia ("heladera" → "madera"): de lo que propone
 * quedan solo las palabras que se parecen de verdad, y nunca los números
 * (medidas, códigos). Null si no queda ninguna corrección.
 */
export function correccionCreible(escrito: string, corregida: string) {
  const antes = escrito.trim().split(/\s+/).map(normalizar);
  const despues = corregida.trim().split(/\s+/);
  if (antes.length !== despues.length) return null;
  const salida = despues.map((d, i) => (d === antes[i] || (!/\d/.test(antes[i] + d) && seParece(antes[i], normalizar(d))) ? d : antes[i]));
  return salida.some((w, i) => w !== antes[i]) ? salida.join(" ") : null;
}

/** Cada palabra buscada aparece tal cual en el texto. */
export function coincideExacto(texto: string, buscadas: string[]) {
  const t = normalizar(texto);
  return buscadas.every((b) => t.includes(b));
}

/** Cada palabra buscada se parece a alguna del texto. */
export function coincideAprox(palabras: string[], buscadas: string[]) {
  return buscadas.every((b) => palabras.some((p) => !RELLENO.has(p) && seParece(b, p)));
}

/** Qué parte de lo buscado se parece al texto (0 a 1): para ordenar "parecidos". */
export function parecido(palabras: string[], buscadas: string[]) {
  if (!buscadas.length) return 0;
  return buscadas.filter((b) => palabras.some((p) => !RELLENO.has(p) && seParece(b, p))).length / buscadas.length;
}

// Las de relleno de tres letras o más: son las que se pueden reconocer mal escritas.
const RELLENO_LARGO = [...RELLENO].filter((r) => r.length >= 3);

// "psra", "pra" o "cn" → "para", "para", "con". Null si no parece una de relleno.
function rellenoMalEscrito(w: string) {
  if (w.length < 2 || /\d/.test(w) || RELLENO.has(w)) return null;
  return RELLENO_LARGO.find((r) => distancia(w, r) <= 1) ?? null;
}

/** "juguete psra gato" → "juguete para gato". Null si no hay nada que arreglar. */
export function arreglarRelleno(t: string) {
  const palabras = palabrasDe(t);
  const bien = palabras.map((w) => rellenoMalEscrito(w) ?? w);
  return bien.some((w, i) => w !== palabras[i]) ? bien.join(" ") : null;
}

/**
 * Con qué vara se busca lo parecido, de la más exigente a la menos:
 * 1. cada palabra se parece a alguna del producto;
 * 2. igual, pero sin exigir las que parecen un "para", "de" o "con" mal escrito;
 * 3. (si se pide "parcial") los que tienen más palabras de las buscadas, por lo
 *    menos la mitad: "juguete rojo para gato" muestra "Juguete para gato".
 * Los números (códigos, medidas) tienen que estar siempre tal cual.
 */
export function criterioParecido(textos: string[][], buscadas: string[], parcial = false): { pasa: (palabras: string[]) => boolean; parcial: boolean } | null {
  const numeros = buscadas.filter((b) => /\d/.test(b));
  const letras = buscadas.filter((b) => !/\d/.test(b));
  if (!letras.length) return null;
  const conNumeros = (ps: string[]) => numeros.every((n) => ps.some((p) => p.includes(n)));
  const todas = (ps: string[]) => conNumeros(ps) && coincideAprox(ps, letras);
  if (textos.some(todas)) return { pasa: todas, parcial: false };

  const firmes = letras.filter((b) => !rellenoMalEscrito(b));
  if (firmes.length && firmes.length < letras.length) {
    const sinRelleno = (ps: string[]) => conNumeros(ps) && coincideAprox(ps, firmes);
    if (textos.some(sinRelleno)) return { pasa: sinRelleno, parcial: false };
  }

  // Alguna de las que coinciden tiene que decir algo (no una letra suelta).
  const largas = firmes.filter((b) => b.length >= 4);
  if (!parcial || firmes.length < 2 || !largas.length) return null;
  const puntos = (ps: string[]) => (conNumeros(ps) && parecido(ps, largas) > 0 ? parecido(ps, firmes) : 0);
  const mejor = textos.reduce((m, ps) => Math.max(m, puntos(ps)), 0);
  return mejor >= 0.5 ? { pasa: (ps) => puntos(ps) === mejor, parcial: true } : null;
}

/** Arma el vocabulario (palabra → cuántas veces aparece) de una lista de textos. */
export function vocabulario(textos: string[]) {
  const v = new Map<string, number>();
  for (const t of textos) for (const p of palabrasDe(t)) if (p.length >= 3) v.set(p, (v.get(p) ?? 0) + 1);
  return v;
}

/**
 * Corrige lo escrito con las palabras que existen: "martiyo de goma" →
 * "martillo de goma". Devuelve null si no hacía falta (o no hay nada parecido).
 */
export function corregir(texto: string, vocab: Map<string, number>) {
  let cambio = false;
  const salida = palabrasDe(texto).map((w) => {
    if (w.length < 3 || RELLENO.has(w)) return w;
    for (const v of vocab.keys()) if (v.includes(w)) return w;
    const tol = tolerancia(w.length);
    let mejor: string | null = null;
    let mejorD = Infinity;
    let mejorN = 0;
    for (const [v, n] of vocab) {
      // Lo que suena igual ("kaja", "caja") gana a lo que tiene una letra distinta.
      const suena = suenaComo(w, v);
      const letras = Math.abs(v.length - w.length) > tol ? Infinity : distancia(w, v);
      const d = suena === 0 ? 0.5 : letras <= tol ? letras : suena === 1 ? 2 : Infinity;
      if (d < Infinity && (d < mejorD || (d === mejorD && n > mejorN))) {
        mejor = v;
        mejorD = d;
        mejorN = n;
      }
    }
    mejor ??= rellenoMalEscrito(w);
    if (!mejor) return w;
    cambio = true;
    return mejor;
  });
  return cambio ? salida.join(" ") : null;
}

/**
 * Le devuelve la ñ y los acentos a lo corregido, como están escritos en los
 * productos o como los puso quien busca: "guante para bano" → "guante para baño".
 */
export function conAcentos(corregida: string, textos: string[]) {
  const escrita = new Map<string, string>();
  for (const t of textos)
    for (const w of t.toLowerCase().normalize("NFC").split(/[^\p{L}\p{N}]+/u)) {
      const n = normalizar(w);
      if (n !== w && !escrita.has(n)) escrita.set(n, w);
    }
  return corregida
    .split(" ")
    .map((w) => escrita.get(w) ?? w)
    .join(" ");
}

export type Busqueda<T> = {
  lista: T[];
  /** No había nada tal cual: la lista es lo que más se parece. */
  aprox: boolean;
  /** Lo escrito, corregido ("martiyo" → "martillo"), si se pudo. */
  corregida: string | null;
};

/**
 * Busca en una lista de productos: primero tal cual y, si no hay nada, lo
 * parecido (errores de tipeo). Los números (códigos, medidas, talles) nunca se
 * corrigen: un código leído con un dígito distinto es otro producto. Por lo
 * mismo, con `aprox` no hay que elegir nada solo al apretar Enter.
 */
export function buscarCorrigiendo<T>(lista: T[], texto: (x: T) => string, q: string): Busqueda<T> {
  const buscadas = palabrasBuscadas(q);
  if (!buscadas.length) return { lista, aprox: false, corregida: null };
  const exactos = lista.filter((x) => coincideExacto(texto(x), buscadas));
  if (exactos.length) return { lista: exactos, aprox: false, corregida: null };
  return buscarParecido(lista, texto, q);
}

/** La segunda mitad de buscarCorrigiendo: solo lo parecido. */
export function buscarParecido<T>(lista: T[], texto: (x: T) => string, q: string): Busqueda<T> {
  const indice = lista.map((x) => ({ x, palabras: palabrasDe(texto(x)) }));
  const criterio = criterioParecido(indice.map((i) => i.palabras), palabrasBuscadas(q), true);
  if (!criterio) return { lista: [], aprox: false, corregida: null };
  const parecidos = indice.filter((i) => criterio.pasa(i.palabras)).map((i) => i.x);
  // Faltó alguna palabra: no se puede decir "te mostramos tal cosa".
  if (criterio.parcial) return { lista: parecidos, aprox: true, corregida: null };
  const corregida = corregir(q, vocabulario(parecidos.map(texto)));
  if (!corregida) return { lista: parecidos, aprox: true, corregida };
  // Primero los que tienen la palabra ya corregida.
  const bien = palabrasBuscadas(corregida);
  const seguro = new Set(parecidos.filter((x) => coincideExacto(texto(x), bien)));
  return { lista: [...seguro, ...parecidos.filter((x) => !seguro.has(x))], aprox: true, corregida: conAcentos(corregida, [q, ...parecidos.map(texto)]) };
}
