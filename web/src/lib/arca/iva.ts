// Las cuentas del IVA de las facturas A y B. Los precios de VeciRed son
// siempre finales (con IVA adentro): acá se separa cuánto es IVA. Todo en
// centavos, para que neto + IVA + exento dé justo el total. Probado en
// iva.test.ts.

// "id" es el código que usa ARCA para cada alícuota; lo exento va aparte.
export const ALICUOTAS = {
  "21": { id: 5, tasa: 21, t: "21 %" },
  "10.5": { id: 4, tasa: 10.5, t: "10,5 %" },
  "27": { id: 6, tasa: 27, t: "27 %" },
  "5": { id: 8, tasa: 5, t: "5 %" },
  "2.5": { id: 9, tasa: 2.5, t: "2,5 %" },
  "0": { id: 3, tasa: 0, t: "0 %" },
  exento: { id: null, tasa: 0, t: "Exento" },
} as const;
export type Alicuota = keyof typeof ALICUOTAS;
// En una lista escrita: un objeto con claves "21" y "27" las ordena solo como números.
export const LISTA_ALICUOTAS: Alicuota[] = ["21", "10.5", "27", "5", "2.5", "0", "exento"];
export const esAlicuota = (x: unknown): x is Alicuota => typeof x === "string" && (LISTA_ALICUOTAS as string[]).includes(x);

export type Desglose = { alicuota: Alicuota; base: number; iva: number };
export type Renglon = { item?: number; nombre: string; cantidad: number; unidad: string; precio: number; importe: number; iva: Alicuota };

const centavos = (n: number) => Math.round(n * 100);
const ordenar = (d: Desglose[]) => d.sort((a, b) => LISTA_ALICUOTAS.indexOf(a.alicuota) - LISTA_ALICUOTAS.indexOf(b.alicuota));

// El precio sin IVA de un importe final.
export const sinIVA = (final: number, a: Alicuota) => Math.round((centavos(final) * 100) / (100 + ALICUOTAS[a].tasa)) / 100;

// Separa el total por alícuota. Si los renglones no suman justo el total
// (un redondeo, una devolución con tope), la diferencia se reparte en proporción.
export function desglosar(renglones: { importe: number; iva: Alicuota }[], total: number): Desglose[] {
  const grupos = new Map<Alicuota, number>();
  for (const r of renglones) if (r.importe > 0) grupos.set(r.iva, (grupos.get(r.iva) ?? 0) + centavos(r.importe));
  const suma = [...grupos.values()].reduce((t, x) => t + x, 0);
  const meta = centavos(total);
  if (!suma || meta <= 0) return [];
  const partes = [...grupos].map(([alicuota, c]) => {
    const exacto = (c * meta) / suma;
    return { alicuota, c: Math.floor(exacto), resto: exacto - Math.floor(exacto) };
  });
  let falta = meta - partes.reduce((t, p) => t + p.c, 0);
  for (const p of [...partes].sort((a, b) => b.resto - a.resto)) {
    if (falta <= 0) break;
    p.c++;
    falta--;
  }
  return ordenar(
    partes
      .filter((p) => p.c > 0)
      .map((p) => {
        const base = centavos(sinIVA(p.c / 100, p.alicuota));
        return { alicuota: p.alicuota, base: base / 100, iva: (p.c - base) / 100 };
      }),
  );
}

// Lo que queda de una factura después de sus notas de crédito, para anularla
// justo por lo que falta.
export function restar(factura: Desglose[], notas: Desglose[][]): Desglose[] {
  return factura
    .map((f) => {
      let base = centavos(f.base);
      let iva = centavos(f.iva);
      for (const n of notas.flat()) {
        if (n.alicuota !== f.alicuota) continue;
        base -= centavos(n.base);
        iva -= centavos(n.iva);
      }
      return { alicuota: f.alicuota, base: Math.max(0, base) / 100, iva: Math.max(0, iva) / 100 };
    })
    .filter((d) => d.base > 0 || d.iva > 0);
}

// Los importes que van en el comprobante.
export function sumar(d: Desglose[]) {
  const t = (xs: number[]) => xs.reduce((a, x) => a + centavos(x), 0) / 100;
  const gravado = d.filter((x) => x.alicuota !== "exento");
  const neto = t(gravado.map((x) => x.base));
  const iva = t(gravado.map((x) => x.iva));
  const exento = t(d.filter((x) => x.alicuota === "exento").map((x) => x.base));
  return { neto, iva, exento, total: t([neto, iva, exento]) };
}
