// Turnos por cajero (supabase/59_turnos_por_cajero.sql). Función opcional de
// "Mi gestión": cada cajero abre contando la plata y cierra contando la que hay.

export type EstadoTurno = {
  turno: { id: number; cajero: string; abierto: string; fondo: number; movimientos: { tipo: string; monto: number; concepto: string }[] } | null;
  deja: number | null; // lo que dejó el último cierre (null: nunca se cerró)
  cajeros: string[]; // los últimos que abrieron, para elegir sin escribir
};

// Lo que se deja en la caja si no se toca nada: todo, si sigue otro cajero; si
// no, el mismo fondo con el que se abrió (o lo que haya, si es menos).
export const dejaSugerido = (contado: number, fondo: number, sigueOtro: boolean) => (sigueOtro ? contado : Math.min(contado, fondo));

export function textoDiferencia(dif: number, plata: (n: number) => string) {
  return dif === 0 ? "cerró justo" : dif > 0 ? `sobraron ${plata(dif)}` : `faltaron ${plata(-dif)}`;
}

// Cuánto le faltó y le sobró a cada cajero (los que escriben su nombre distinto
// en mayúsculas van juntos), primero a quien más le faltó.
export function porCajero(cierres: { cajero: string | null; efectivo_esperado: number | string; efectivo_contado: number | string }[]) {
  const m = new Map<string, { nombre: string; turnos: number; justos: number; faltante: number; sobrante: number }>();
  for (const c of cierres) {
    if (!c.cajero) continue;
    const clave = c.cajero.trim().toLowerCase();
    const x = m.get(clave) ?? { nombre: c.cajero.trim(), turnos: 0, justos: 0, faltante: 0, sobrante: 0 };
    const dif = Math.round((Number(c.efectivo_contado) - Number(c.efectivo_esperado)) * 100) / 100;
    x.turnos++;
    if (dif === 0) x.justos++;
    else if (dif > 0) x.sobrante += dif;
    else x.faltante -= dif;
    m.set(clave, x);
  }
  return [...m.values()].sort((a, b) => b.faltante - a.faltante || b.turnos - a.turnos);
}
