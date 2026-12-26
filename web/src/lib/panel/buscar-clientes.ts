import { buscarCorrigiendo } from "@/lib/busqueda";

type Cliente = { nombre: string; telefono?: string | null };

// El teléfono va también sin espacios ni guiones: "1155551234" encuentra "11 5555-1234".
const texto = (c: Cliente) => [c.nombre, c.telefono, c.telefono?.replace(/\D/g, "")].filter(Boolean).join(" ");

/**
 * Busca clientes por nombre o teléfono sin que importen los acentos ni el orden
 * ("gomez maria" encuentra "María Gómez"); si no hay nada, lo más parecido
 * ("Gonsales" → "González"). Con `aprox` no hay que elegir a nadie solo.
 */
export function buscarClientes<T extends Cliente>(clientes: T[], q: string) {
  const digitos = q.replace(/\D/g, "");
  // Un teléfono escrito de otra forma ("11-5555 1234", "(011) 5555…").
  if (digitos.length >= 6 && !/\p{L}/u.test(q)) {
    const lista = clientes.filter((c) => c.telefono?.replace(/\D/g, "").includes(digitos.replace(/^0/, "")));
    return { lista, aprox: false, corregida: null };
  }
  return buscarCorrigiendo(clientes, texto, q);
}
