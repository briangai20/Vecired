// Reposición según lo que se vende: cuánto pedir para llegar hasta la entrega
// siguiente del proveedor sin quedarse corto, y qué se va a terminar antes de
// que vuelva aunque todavía no haya bajado del mínimo. Probado en
// reposicion.test.ts.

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
};

// stock y mínimo del producto, lo vendido en 30 días y las visitas del proveedor.
export function planReposicion(p: { stock: number; minimo: number | null; vendido30: number }, v: { siguiente: number }): Plan {
  const stock = Math.max(p.stock, 0);
  const porDia = p.vendido30 > 0 ? p.vendido30 / 30 : 0;
  const cubrir = Math.max(v.siguiente, 1);
  if (!porDia) {
    // Sin ventas en el local: como siempre, hasta el doble del mínimo.
    return { porDia: 0, duraDias: null, cubrir, sugerido: Math.max((p.minimo ?? 0) * 2 - stock, 1), seTermina: false };
  }
  // Lo que se va a vender hasta que llegue la entrega siguiente, más un
  // resto de seguridad: el mínimo, o dos días de venta si no tiene.
  const seguridad = p.minimo ?? Math.ceil(porDia * 2);
  const necesita = Math.ceil(porDia * cubrir) + seguridad;
  return {
    porDia,
    duraDias: Math.floor(stock / porDia),
    cubrir,
    sugerido: Math.max(necesita - stock, 1),
    seTermina: stock - porDia * cubrir < seguridad,
  };
}

// "vendés 2 por día", "vendés 1 cada 4 días"
export function textoRitmo(porDia: number) {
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
