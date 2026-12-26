import { distancia, normalizar, palabrasBuscadas, sonido } from "./busqueda";

// "Ya tenés uno parecido": al cargar un producto, busca entre los del comercio
// los que dicen lo mismo aunque cambie el orden, el plural, un acento o una
// letra. Si cambia un número, el talle o el color, es otro producto.

export type DatosProducto = { nombre: string; marca?: string | null; medida?: string | null; color?: string | null };

// "Correa 5M" y "correa 5 m" son iguales; "x metro" es lo mismo que "por metro".
const palabras = (t: string) => {
  const limpio = normalizar(t)
    .replace(/(\d)([a-z])/g, "$1 $2")
    .replace(/([a-z])(\d)/g, "$1 $2");
  return limpio ? palabrasBuscadas(limpio).filter((p) => p !== "x") : [];
};

// Lo corto y los números, tal cual; en lo largo se perdona una letra.
const misma = (a: string, b: string) =>
  a === b || (a.length >= 4 && b.length >= 4 && !/\d/.test(a + b) && (sonido(a) === sonido(b) || (a.length >= 5 && b.length >= 5 && Math.abs(a.length - b.length) <= 1 && distancia(a, b) <= 1)));

// Cada palabra de uno tiene su par en el otro, y no sobra ninguna.
function mismas(a: string[], b: string[]) {
  if (!a.length || a.length !== b.length) return false;
  const quedan = [...b];
  // Primero las idénticas, para que una parecida no les saque el lugar.
  const sueltas = a.filter((p) => {
    const i = quedan.indexOf(p);
    if (i >= 0) quedan.splice(i, 1);
    return i < 0;
  });
  return sueltas.every((p) => {
    const i = quedan.findIndex((q) => misma(p, q));
    if (i >= 0) quedan.splice(i, 1);
    return i >= 0;
  });
}

const CAMPOS = ["marca", "medida", "color"] as const;

function preparar(p: DatosProducto) {
  const nombre = palabras(p.nombre);
  const campos = CAMPOS.map((c) => palabras(p[c] ?? ""));
  return { nombre, campos, todo: [...new Set([...nombre, ...campos.flat()])] };
}

/** Prepara la lista una sola vez y devuelve la función que busca los parecidos a uno nuevo. */
export function buscadorDeRepetidos<T extends DatosProducto>(existentes: T[]) {
  const listos = existentes.map((p) => ({ p, ...preparar(p) }));
  return (nuevo: DatosProducto): T[] => {
    const n = preparar(nuevo);
    if (n.nombre.join("").length < 3) return [];
    return listos
      .filter(
        (e) =>
          // El mismo nombre, salvo que los dos digan otra marca, medida o color…
          (mismas(n.nombre, e.nombre) && n.campos.every((c, i) => !c.length || !e.campos[i].length || mismas(c, e.campos[i]))) ||
          // …o lo mismo repartido distinto: "Hilo" de color negro e "Hilo negro".
          mismas(n.todo, e.todo),
      )
      .map((e) => e.p);
  };
}
