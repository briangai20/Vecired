// Horario de ingreso del equipo (supabase/69_presupuestos_y_horario_del_equipo.sql):
// los encargados y empleados entran desde una hora antes de abrir hasta una
// después de cerrar. La cuenta la hace la base; acá, cómo se cuenta en pantalla.

export const HORAS_INGRESO = [1, 2, 4, 8, 12];
export const AVISAR_ANTES = 15; // minutos

const ZONA = { timeZone: "America/Argentina/Buenos_Aires" } as const;
const dia = (d: Date) => d.toLocaleDateString("en-CA", ZONA);

export const horaDe = (iso: string) => new Date(iso).toLocaleTimeString("es-AR", { ...ZONA, hour: "numeric", minute: "2-digit", hourCycle: "h23" });

// "hoy a las 8:00", "mañana a las 8:00" o "el lunes 28/12 a las 8:00"
export function cuandoAbre(iso: string, ahora = new Date()) {
  const d = new Date(iso);
  const cual =
    dia(d) === dia(ahora)
      ? "hoy"
      : dia(d) === dia(new Date(ahora.getTime() + 86_400_000))
        ? "mañana"
        : `el ${d.toLocaleDateString("es-AR", { ...ZONA, weekday: "long" })} ${d.toLocaleDateString("es-AR", { ...ZONA, day: "numeric", month: "numeric" })}`;
  return `${cual} a las ${horaDe(iso)}`;
}

export const textoHoras = (n: number) => (n === 1 ? "1 hora" : `${n} horas`);

export const mensajeCodigoIngreso = (codigo: string, horas: number, comercio: string) =>
  `Código para entrar al panel de ${comercio} fuera de horario: *${codigo}*\nSirve una sola vez, en las próximas 24 horas. Desde que lo ponés, podés usar el panel ${textoHoras(horas)}.`;
