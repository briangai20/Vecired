// Una oferta programada (con "desde" más adelante) todavía no vale: no se
// muestra ni cambia precios. Sin "desde", ya empezó.

/** Filtro para las consultas: .or(yaEmpezo(hoy)) */
export const yaEmpezo = (hoy: string) => `desde.is.null,desde.lte.${hoy}`;

export type EstadoFechas = "programada" | "vigente" | "vencida";
export function estadoOferta(o: { desde: string | null; hasta: string }, hoy: string): EstadoFechas {
  if (o.hasta < hoy) return "vencida";
  return o.desde && o.desde > hoy ? "programada" : "vigente";
}
