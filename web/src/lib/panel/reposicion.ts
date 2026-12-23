// Reposición según lo que se vende: cuánto pedir para llegar hasta la entrega
// siguiente del proveedor sin quedarse corto, y qué se va a terminar antes de
// que vuelva aunque todavía no haya bajado del mínimo. Probado en
// reposicion.test.ts.

import { redondear3, textoCantidad, vaSuelto } from "./peso";

// Días hasta la próxima visita del proveedor (0 = pasa hoy) y hasta la
// siguiente a esa. Sin días cargados, se supone una vez por semana.
export function visitas(dias: number[], hoy: number): { proxima: number; siguiente: number; conDias: boolean } {
  const d = [...new Set(dias.filter((x) => x >= 0 && x <= 6))];
  if (!d.length) return { proxima: 0, siguiente: 7, conDias: false };
  const faltan = (desde: number) => Math.min(...d.map((x) => (((x - desde) % 7) + 7) % 7 || 7));
  const proxima = d.includes(hoy) ? 0 : faltan(hoy);
  const siguiente = proxima + faltan((hoy + proxima) % 7);
  return { proxima, siguiente, conDias: true };
}

export type Plan = {
  porDia: number; // lo que se vende por día (promedio de 30 días)
  duraDias: number | null; // cuántos días alcanza el stock (null: no se vendió)
  cubrir: number; // días que tiene que cubrir el pedido
  sugerido: number; // cuánto pedir
  seTermina: boolean; // se termina (o baja del mínimo) antes de la entrega siguiente
  tope: number | null; // el máximo que se tuvo en cuenta
  quedaCorto: boolean; // ni llegando al máximo alcanza hasta la entrega siguiente
};

// El máximo sirve si supera al mínimo; si no, no se usa (se avisa al cargarlo).
export const topeDe = (minimo: number | null, maximo: number | null | undefined) => (maximo != null && maximo > (minimo ?? 0) ? maximo : null);

// Lo que sobra por encima del máximo.
export const deMas = (stock: number, minimo: number | null, maximo: number | null | undefined) => {
  const tope = topeDe(minimo, maximo);
  return tope == null ? 0 : Math.max(0, redondear3(stock - tope));
};

// Mínimo y máximo según lo que se vende: una semana y tres semanas de venta.
export function sugerirNiveles(vendido30: number, unidad?: string) {
  const semana = (vendido30 / 30) * 7;
  const minimo = vaSuelto(unidad) ? Math.max(0.5, Math.ceil(redondear3(semana * 2)) / 2) : Math.max(1, Math.ceil(redondear3(semana)));
  const maximo = vaSuelto(unidad) ? Math.max(minimo + 0.5, Math.ceil(redondear3(semana * 6)) / 2) : Math.max(minimo + 1, Math.ceil(redondear3(semana * 3)));
  return { minimo, maximo };
}

// stock y mínimo del producto, lo vendido en 30 días y las visitas del proveedor.
export function planReposicion(p: { stock: number; minimo: number | null; maximo?: number | null; vendido30: number; unidad?: string }, v: { siguiente: number }): Plan {
  const stock = Math.max(p.stock, 0);
  const porDia = p.vendido30 > 0 ? p.vendido30 / 30 : 0;
  const cubrir = Math.max(v.siguiente, 1);
  // Con un máximo, nunca más de lo que falta para llegar a él.
  const tope = topeDe(p.minimo, p.maximo);
  const lugar = tope == null ? Infinity : Math.max(0, redondear3(tope - stock));
  // Por peso se pide redondeando para arriba al medio kilo; por unidad, enteros.
  const pedir = (n: number) => Math.min(lugar, vaSuelto(p.unidad) ? Math.max(Math.ceil(redondear3(n) * 2) / 2, 0.5) : Math.max(Math.ceil(n), 1));
  if (!porDia) {
    // Sin ventas en el local: hasta el máximo o, si no tiene, el doble del mínimo.
    return { porDia: 0, duraDias: null, cubrir, sugerido: pedir((tope ?? (p.minimo ?? 0) * 2) - stock), seTermina: false, tope, quedaCorto: false };
  }
  // Lo que se va a vender hasta que llegue la entrega siguiente, más un
  // resto de seguridad: el mínimo, o dos días de venta si no tiene.
  const seguridad = p.minimo ?? (vaSuelto(p.unidad) ? porDia * 2 : Math.ceil(porDia * 2));
  const necesita = (vaSuelto(p.unidad) ? porDia * cubrir : Math.ceil(porDia * cubrir)) + seguridad;
  return {
    porDia,
    duraDias: Math.floor(stock / porDia),
    cubrir,
    sugerido: pedir(necesita - stock),
    // Si ya está en el máximo no hay nada para pedir.
    seTermina: lugar > 0 && stock - porDia * cubrir < seguridad,
    tope,
    quedaCorto: tope != null && tope < redondear3(porDia * cubrir),
  };
}

// "vendés 2 por día", "vendés 1 cada 4 días"
export function textoRitmo(porDia: number, unidad?: string) {
  if (vaSuelto(unidad)) return porDia >= 0.1 ? `vendés ${textoCantidad(Math.round(porDia * 10) / 10, unidad)} por día` : `vendés ${textoCantidad(Math.max(0.01, Math.round(porDia * 700) / 100), unidad)} por semana`;
  if (porDia >= 1) {
    const n = Math.round(porDia * 10) / 10;
    return `vendés ${n.toLocaleString("es-AR")} por día`;
  }
  const cada = Math.round(1 / porDia);
  return cada <= 1 ? "vendés 1 por día" : `vendés 1 cada ${cada} días`;
}

export function textoDura(dura: number | null) {
  if (dura == null) return null;
  if (dura <= 0) return "se termina hoy";
  if (dura === 1) return "alcanza para 1 día";
  return dura > 60 ? "alcanza para más de 2 meses" : `alcanza para ${dura} días`;
}
