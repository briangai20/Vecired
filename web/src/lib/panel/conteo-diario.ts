// Conteo de a poco (conteo cíclico): en vez de cerrar el local para contar
// todo, cada día se cuentan unos pocos productos. Primero los que nunca se
// contaron o hace más que no, los que más se venden, los que tuvieron
// diferencias y los que tienen stock negativo. Probado en conteo-diario.test.ts.

export type DatoConteo = {
  id: number;
  stock: number;
  vendido30: number;
  contadoEn: string | null; // último conteo (ISO)
  diferencias: number; // cuántas veces un conteo encontró diferencia
};

export type Motivo = "negativo" | "nunca" | "diferencias" | "vende" | "hace";
export type Propuesto = { id: number; motivo: Motivo; dias: number | null; hoy: boolean };

const DIA = 86_400_000;

// Puntaje: más alto, antes se cuenta.
function puntaje(d: DatoConteo, ahora: number) {
  const dias = d.contadoEn ? Math.floor((ahora - new Date(d.contadoEn).getTime()) / DIA) : null;
  let p = dias == null ? 60 : Math.min(dias, 60);
  p += Math.min(d.vendido30, 30);
  p += 15 * Math.min(d.diferencias, 3);
  if (d.stock < 0) p += 100;
  // Contado hace menos de una semana y sin problemas: casi no hace falta.
  if (dias != null && dias < 7 && d.stock >= 0) p -= 50;
  return { p, dias };
}

function motivo(d: DatoConteo, dias: number | null): Motivo {
  if (d.stock < 0) return "negativo";
  if (dias == null) return "nunca";
  if (d.diferencias > 0) return "diferencias";
  if (d.vendido30 >= 10) return "vende";
  return "hace";
}

// inicioHoy: el comienzo del día en Argentina (ms). Lo contado hoy queda en
// la lista (tildado) para que la lista del día no cambie mientras se cuenta.
export function paraContarHoy(datos: DatoConteo[], cuantos: number, ahora: number, inicioHoy: number): Propuesto[] {
  const hechos: Propuesto[] = [];
  const resto: { d: DatoConteo; p: number; dias: number | null }[] = [];
  for (const d of datos) {
    if (d.contadoEn && new Date(d.contadoEn).getTime() >= inicioHoy) hechos.push({ id: d.id, motivo: "hace", dias: 0, hoy: true });
    else {
      const { p, dias } = puntaje(d, ahora);
      resto.push({ d, p, dias });
    }
  }
  resto.sort((x, y) => y.p - x.p || x.d.id - y.d.id);
  const faltan = Math.max(cuantos - hechos.length, 0);
  return [...hechos.slice(0, cuantos), ...resto.slice(0, faltan).map(({ d, dias }) => ({ id: d.id, motivo: motivo(d, dias), dias, hoy: false }))];
}

export function textoMotivo(m: Motivo, dias: number | null) {
  switch (m) {
    case "negativo":
      return "el stock da negativo";
    case "nunca":
      return "nunca se contó";
    case "diferencias":
      return "tuvo diferencias al contarlo";
    case "vende":
      return "se vende mucho";
    default:
      return dias != null ? `se contó hace ${dias} ${dias === 1 ? "día" : "días"}` : "";
  }
}
