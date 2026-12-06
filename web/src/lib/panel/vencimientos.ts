// Cuentas de los vencimientos (supabase/36_vencimientos.sql). Las fechas van
// como "AAAA-MM-DD" (día de Argentina). Están acá para probarlas (vencimientos.test.ts).

export type GrupoVencimiento = "vencido" | "semana" | "mes" | "despues";

// Hasta cuántos días antes avisamos (menú, inicio y resumen de la semana).
export const DIAS_AVISO = 7;

const dia = (f: string) => Date.UTC(Number(f.slice(0, 4)), Number(f.slice(5, 7)) - 1, Number(f.slice(8, 10)));

// Días que faltan (negativo: ya venció).
export const diasHasta = (vence: string, hoy: string) => Math.round((dia(vence) - dia(hoy)) / 86_400_000);

// La fecha que está `dias` después de `hoy`.
export const sumarDias = (hoy: string, dias: number) => new Date(dia(hoy) + dias * 86_400_000).toISOString().slice(0, 10);

export function estadoVencimiento(vence: string, hoy: string): { dias: number; grupo: GrupoVencimiento; texto: string } {
  const dias = diasHasta(vence, hoy);
  const grupo: GrupoVencimiento = dias < 0 ? "vencido" : dias <= DIAS_AVISO ? "semana" : dias <= 30 ? "mes" : "despues";
  const texto =
    dias < -1
      ? `Venció hace ${-dias} días`
      : dias === -1
        ? "Venció ayer"
        : dias === 0
          ? "Vence hoy"
          : dias === 1
            ? "Vence mañana"
            : dias <= 30
              ? `Vence en ${dias} días`
              : `Vence el ${vence.slice(8, 10)}/${vence.slice(5, 7)}/${vence.slice(0, 4)}`;
  return { dias, grupo, texto };
}
