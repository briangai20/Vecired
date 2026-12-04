// Supabase devuelve hasta 1000 filas por consulta (aunque se pida más con
// .limit). Para traer todo, se pide de a páginas con .range(desde, hasta).
// La consulta tiene que tener un orden fijo (.order) para no repetir filas.
export async function todas<T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null }>, tope = 20_000): Promise<T[]> {
  const filas: T[] = [];
  for (let i = 0; i < tope; i += 1000) {
    const { data } = await pedir(i, Math.min(i + 999, tope - 1));
    filas.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return filas;
}

// Igual, pero con la forma { data } de una consulta común (para usarla en Promise.all).
export const paginado = async <T>(pedir: (desde: number, hasta: number) => PromiseLike<{ data: T[] | null }>, tope?: number) => ({ data: await todas(pedir, tope) });
