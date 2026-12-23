import { sumarCantidades } from "./peso";

// Roturas y pérdidas: qué tipos hay y las cuentas del mes. Probado en
// perdidas.test.ts.

export const TIPOS_PERDIDA = {
  rotura: { t: "Se rompió", icono: "💥" },
  robo: { t: "Robo o faltante", icono: "🕵️" },
  perdida: { t: "Se perdió", icono: "❓" },
  vencido: { t: "Se venció", icono: "🗑️" },
  uso: { t: "Uso del local", icono: "🧰" },
  otro: { t: "Otro motivo", icono: "✏️" },
} as const;
export type TipoPerdida = keyof typeof TIPOS_PERDIDA;
export const esTipoPerdida = (t: string): t is TipoPerdida => t in TIPOS_PERDIDA;

export type Perdida = {
  producto: string;
  productoId: number | null;
  cantidad: number;
  unidad?: string;
  tipo: TipoPerdida;
  costo: number | null; // costo unitario de compra
  precio: number | null; // precio de venta
};

// Lo que vale una pérdida: a costo si está cargado; si no, a precio de venta
// (se avisa, porque así se ve más grande de lo que fue).
export const valorPerdida = (p: Perdida) => p.cantidad * (p.costo ?? p.precio ?? 0);

export function resumenPerdidas(lista: Perdida[]) {
  type Suma = { items: Perdida[]; unidades: number; valor: number };
  const porTipo = new Map<TipoPerdida, Suma>();
  const porProducto = new Map<string, Suma & { producto: string }>();
  let total = 0;
  let unidades = 0;
  let sinCosto = 0; // pérdidas valuadas a precio de venta
  for (const p of lista) {
    const v = valorPerdida(p);
    total += v;
    unidades += p.cantidad;
    if (p.costo == null) sinCosto++;
    const t = porTipo.get(p.tipo) ?? { items: [], unidades: 0, valor: 0 };
    porTipo.set(p.tipo, { items: [...t.items, p], unidades: t.unidades + p.cantidad, valor: t.valor + v });
    const k = p.productoId != null ? `#${p.productoId}` : p.producto;
    const x = porProducto.get(k) ?? { producto: p.producto, items: [], unidades: 0, valor: 0 };
    porProducto.set(k, { producto: x.producto, items: [...x.items, p], unidades: x.unidades + p.cantidad, valor: x.valor + v });
  }
  return {
    total: Math.round(total * 100) / 100,
    unidades,
    cuanto: sumarCantidades(lista), // "3 unidades y 0,4 kg"
    sinCosto,
    porTipo: [...porTipo.entries()].map(([tipo, { items, ...x }]) => ({ tipo, ...x, cuanto: sumarCantidades(items) })).sort((a, b) => b.valor - a.valor || b.unidades - a.unidades),
    masPerdidos: [...porProducto.values()].sort((a, b) => b.valor - a.valor || b.unidades - a.unidades).slice(0, 5).map(({ items, ...x }) => ({ ...x, cuanto: sumarCantidades(items) })),
  };
}

// Comparación con el mes anterior: "+40 %", "−10 %" o null si no hay con qué.
export function variacion(actual: number, anterior: number) {
  if (anterior <= 0) return null;
  const v = Math.round(((actual - anterior) / anterior) * 100);
  return v === 0 ? "igual" : `${v > 0 ? "+" : "−"}${Math.abs(v)} %`;
}
