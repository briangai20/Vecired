// Redondeo del total cuando pagan en efectivo (función "redondeo" de Mi
// gestión, supabase/61_redondeo_en_efectivo.sql). Siempre baja: la diferencia
// queda a favor del cliente. Probado en redondeo.test.ts.

export const PASOS_REDONDEO = [10, 50, 100] as const;

// Lo que no se cobra. Una venta más chica que el paso no se redondea.
export function redondeoDe(total: number, paso: number) {
  if (!(paso > 0) || total < paso) return 0;
  const centavos = Math.round(total * 100);
  return (centavos % (paso * 100)) / 100;
}
