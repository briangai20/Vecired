// Códigos de barras para las etiquetas de góndola, sin librerías: EAN-13 y
// EAN-8 (los de los productos de fábrica; un UPC-A de 12 números se escribe
// como EAN-13 con un 0 adelante) y Code 128 para cualquier otro código propio
// del comercio. Devuelve los módulos (1 = barra, 0 = espacio) para dibujarlos.
// Se prueba leyéndolos con el mismo lector de la cámara (codigo-barras.test.ts).

export type CodigoBarras = { tipo: "EAN-13" | "EAN-8" | "Code 128"; modulos: string; texto: string };

const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const R = L.map((p) => [...p].map((b) => (b === "1" ? "0" : "1")).join(""));
const G = R.map((p) => [...p].reverse().join(""));
// Qué tabla (L o G) usa cada número de la izquierda, según el primer número del EAN-13.
const PARIDAD = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];

// Dígito verificador de EAN/UPC (los números sin el último).
export function verificadorEan(numeros: string) {
  const suma = [...numeros].reverse().reduce((t, d, i) => t + Number(d) * (i % 2 === 0 ? 3 : 1), 0);
  return String((10 - (suma % 10)) % 10);
}
const eanValido = (c: string) => verificadorEan(c.slice(0, -1)) === c.slice(-1);

function ean13(c: string) {
  const izq = [...c.slice(1, 7)].map((d, i) => (PARIDAD[Number(c[0])][i] === "L" ? L : G)[Number(d)]).join("");
  const der = [...c.slice(7)].map((d) => R[Number(d)]).join("");
  return `101${izq}01010${der}101`;
}
const ean8 = (c: string) => `101${[...c.slice(0, 4)].map((d) => L[Number(d)]).join("")}01010${[...c.slice(4)].map((d) => R[Number(d)]).join("")}101`;

// Code 128: ancho de barras y espacios de cada símbolo (0 a 105) y la parada.
const C128 = (
  "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 " +
  "221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 " +
  "231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 " +
  "314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 " +
  "111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 " +
  "114131 311141 411131 211412 211214 211232"
).split(" ");
const PARADA = "2331112";
const INICIO_B = 104;
const INICIO_C = 105;
const A_C = 99; // pasar a números de a pares
const A_B = 100; // volver a letras

const anchos = (w: string) => [...w].map((n, i) => (i % 2 === 0 ? "1" : "0").repeat(Number(n))).join("");

function code128(c: string) {
  // Tramos de 4 o más números se escriben de a pares (Code C): la etiqueta queda más angosta.
  const tramos = c.match(/\d{4,}|[^\d]+|\d{1,3}/g) ?? [];
  const valores: number[] = [];
  let set: "B" | "C" | null = null;
  for (let t of tramos) {
    if (/^\d{4,}$/.test(t)) {
      // Si es impar, el primer número va con letras.
      if (t.length % 2) {
        if (set !== "B") valores.push(set ? A_B : INICIO_B);
        set = "B";
        valores.push(t.charCodeAt(0) - 32);
        t = t.slice(1);
      }
      valores.push(set === null ? INICIO_C : set === "C" ? -1 : A_C);
      set = "C";
      for (let i = 0; i < t.length; i += 2) valores.push(Number(t.slice(i, i + 2)));
    } else {
      if (set !== "B") valores.push(set ? A_B : INICIO_B);
      set = "B";
      for (const ch of t) valores.push(ch.charCodeAt(0) - 32);
    }
  }
  const limpios = valores.filter((v) => v >= 0);
  const control = limpios.reduce((t, v, i) => t + v * (i === 0 ? 1 : i), 0) % 103;
  return [...limpios, control].map((v) => anchos(C128[v])).join("") + anchos(PARADA);
}

// El código de barras de un producto, o null si no tiene código o no se puede escribir.
export function codigoDeBarras(codigo: string | null | undefined): CodigoBarras | null {
  const c = (codigo ?? "").trim();
  if (!c || c.length > 30) return null;
  if (/^\d{13}$/.test(c) && eanValido(c)) return { tipo: "EAN-13", modulos: ean13(c), texto: c };
  if (/^\d{12}$/.test(c) && eanValido(c)) return { tipo: "EAN-13", modulos: ean13(`0${c}`), texto: c };
  if (/^\d{8}$/.test(c) && eanValido(c)) return { tipo: "EAN-8", modulos: ean8(c), texto: c };
  // Code 128 escribe letras, números y signos comunes (sin tildes ni ñ).
  if (!/^[\x20-\x7e]+$/.test(c)) return null;
  return { tipo: "Code 128", modulos: code128(c), texto: c };
}

// Las barras como rectángulos (x y ancho en módulos), juntando las seguidas.
export function barras(modulos: string) {
  const r: { x: number; ancho: number }[] = [];
  for (let i = 0; i < modulos.length; i++) {
    if (modulos[i] !== "1") continue;
    let j = i;
    while (modulos[j + 1] === "1") j++;
    r.push({ x: i, ancho: j - i + 1 });
    i = j;
  }
  return r;
}
