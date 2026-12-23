// Ganancia por producto: cuánto deja cada uno, cuáles hacen la mayor parte de
// la venta (A, B y C), para cuántos días alcanza el stock y cuánta plata hay
// en mercadería. Probado en ganancia.test.ts.

export type ProductoGanancia = {
  id: number;
  nombre: string;
  precio: number | null; // precio de venta de hoy
  costo: number | null; // último costo de compra
  stock: number | null;
  exacto: boolean;
  unidad?: string;
};
export type VentaProducto = { productoId: number | null; nombre: string; unidades: number; vendido: number };

export type Clase = "A" | "B" | "C" | "-";
export type FilaGanancia = {
  clave: string;
  id: number | null;
  nombre: string;
  unidades: number;
  unidad?: string; // si va por peso, "unidades" son kilos (metros, litros)
  vendido: number;
  ganancia: number | null; // lo vendido menos lo que costó (si hay costo)
  margen: number | null; // % de ganancia sobre lo vendido
  margenHoy: number | null; // % con el precio y el costo de hoy
  clase: Clase; // A: el 80 % de la venta; B: el 15 % siguiente; C: el resto; "-": no se vendió
  stock: number | null; // unidades (si lleva cantidad exacta)
  diasStock: number | null; // para cuántos días alcanza lo que hay, al ritmo de venta
  enStock: number | null; // plata en mercadería (stock × costo)
};

export const MARGEN_BAJO = 15; // % por debajo del cual conviene revisar el precio

const pct = (parte: number, total: number) => (total > 0 ? Math.round((parte / total) * 1000) / 10 : null);

export function gananciaPorProducto(productos: ProductoGanancia[], ventas: VentaProducto[], dias: number): FilaGanancia[] {
  const porId = new Map(productos.map((p) => [p.id, p]));
  const vendidos = new Map<string, VentaProducto>();
  for (const v of ventas) {
    const k = v.productoId != null && porId.has(v.productoId) ? `#${v.productoId}` : `n:${v.nombre.trim().toLowerCase()}`;
    const x = vendidos.get(k);
    vendidos.set(k, x ? { ...x, unidades: x.unidades + v.unidades, vendido: x.vendido + v.vendido } : { ...v });
  }

  const filas: FilaGanancia[] = [];
  const fila = (clave: string, p: ProductoGanancia | undefined, v: VentaProducto | undefined): FilaGanancia => {
    const unidades = v?.unidades ?? 0;
    const vendido = v?.vendido ?? 0;
    const costo = p?.costo != null && p.costo > 0 ? p.costo : null;
    const ganancia = costo != null && unidades > 0 ? vendido - costo * unidades : null;
    const stock = p?.exacto ? Math.max(0, p.stock ?? 0) : null;
    const porDia = unidades / dias;
    return {
      clave,
      id: p?.id ?? null,
      nombre: p?.nombre ?? v?.nombre ?? "",
      unidades,
      unidad: p?.unidad,
      vendido,
      ganancia,
      margen: ganancia != null ? pct(ganancia, vendido) : null,
      margenHoy: costo != null && p?.precio ? pct(p.precio - costo, p.precio) : null,
      clase: "-",
      stock,
      diasStock: stock != null && porDia > 0 ? Math.round(stock / porDia) : null,
      enStock: stock != null && costo != null ? stock * costo : null,
    };
  };
  for (const p of productos) filas.push(fila(`#${p.id}`, p, vendidos.get(`#${p.id}`)));
  for (const [k, v] of vendidos) if (k.startsWith("n:")) filas.push(fila(k, undefined, v));

  // Clases por lo vendido: de mayor a menor, hasta el 80 % es A, hasta el 95 % es B.
  const total = filas.reduce((t, f) => t + Math.max(0, f.vendido), 0);
  let acumulado = 0;
  for (const f of [...filas].filter((f) => f.vendido > 0).sort((a, b) => b.vendido - a.vendido)) {
    const antes = acumulado / total;
    acumulado += f.vendido;
    f.clase = antes < 0.8 ? "A" : antes < 0.95 ? "B" : "C";
  }
  return filas;
}

export function resumenGanancia(filas: FilaGanancia[]) {
  const vendido = filas.reduce((t, f) => t + f.vendido, 0);
  const conCosto = filas.filter((f) => f.ganancia != null);
  const vendidoConCosto = conCosto.reduce((t, f) => t + f.vendido, 0);
  const ganancia = conCosto.reduce((t, f) => t + (f.ganancia ?? 0), 0);
  const clases = { A: 0, B: 0, C: 0 };
  for (const f of filas) if (f.clase !== "-") clases[f.clase]++;
  const deA = filas.filter((f) => f.clase === "A").reduce((t, f) => t + f.vendido, 0);
  return {
    vendido,
    ganancia,
    margen: pct(ganancia, vendidoConCosto),
    vendidoSinCosto: vendido - vendidoConCosto,
    clases,
    partA: pct(deA, vendido), // qué parte de la venta hacen los A
    enStock: filas.reduce((t, f) => t + (f.enStock ?? 0), 0),
    margenBajo: filas.filter((f) => f.margenHoy != null && f.margenHoy < MARGEN_BAJO).sort((a, b) => (a.margenHoy ?? 0) - (b.margenHoy ?? 0)),
    // Plata quieta: hay stock para más de 90 días (o no se vendió nada) y tiene costo.
    sobrestock: filas
      .filter((f) => (f.enStock ?? 0) > 0 && (f.diasStock == null ? f.unidades === 0 : f.diasStock > 90))
      .sort((a, b) => (b.enStock ?? 0) - (a.enStock ?? 0)),
  };
}

export const ORDENES = {
  ganancia: "Más ganancia",
  vendido: "Más vendido",
  margen: "Menos margen",
  stock: "Más plata en stock",
} as const;
export type Orden = keyof typeof ORDENES;

export function ordenar(filas: FilaGanancia[], orden: Orden) {
  const n = (x: number | null, vacio: number) => (x == null ? vacio : x);
  const por: Record<Orden, (a: FilaGanancia, b: FilaGanancia) => number> = {
    ganancia: (a, b) => n(b.ganancia, -Infinity) - n(a.ganancia, -Infinity) || b.vendido - a.vendido,
    vendido: (a, b) => b.vendido - a.vendido || b.unidades - a.unidades,
    margen: (a, b) => n(a.margenHoy ?? a.margen, Infinity) - n(b.margenHoy ?? b.margen, Infinity) || b.vendido - a.vendido,
    stock: (a, b) => n(b.enStock, -1) - n(a.enStock, -1),
  };
  return [...filas].sort((a, b) => por[orden](a, b) || a.nombre.localeCompare(b.nombre, "es"));
}
