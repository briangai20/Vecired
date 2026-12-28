// Las letras de las facturas y los códigos que les pone ARCA. Aparte de
// piezas.ts para que las pantallas no carguen lo de la firma.

export const TIPOS = { facturaA: 1, notaDebitoA: 2, notaCreditoA: 3, facturaB: 6, notaDebitoB: 7, notaCreditoB: 8, facturaC: 11, notaDebitoC: 12, notaCreditoC: 13 } as const;
export const NOMBRE_TIPO: Record<number, string> = {
  1: "Factura A",
  2: "Nota de débito A",
  3: "Nota de crédito A",
  6: "Factura B",
  7: "Nota de débito B",
  8: "Nota de crédito B",
  11: "Factura C",
  12: "Nota de débito C",
  13: "Nota de crédito C",
};
export const FACTURAS: number[] = [TIPOS.facturaA, TIPOS.facturaB, TIPOS.facturaC];
export const NOTAS_CREDITO: number[] = [TIPOS.notaCreditoA, TIPOS.notaCreditoB, TIPOS.notaCreditoC];
export const esFactura = (tipo: number) => FACTURAS.includes(tipo);
export const esNotaCredito = (tipo: number) => NOTAS_CREDITO.includes(tipo);
export type Letra = "A" | "B" | "C";
export const letraDe = (tipo: number): Letra => (tipo <= 3 ? "A" : tipo <= 8 ? "B" : "C");
export const FACTURA_DE: Record<Letra, number> = { A: TIPOS.facturaA, B: TIPOS.facturaB, C: TIPOS.facturaC };
export const NOTA_DE: Record<Letra, number> = { A: TIPOS.notaCreditoA, B: TIPOS.notaCreditoB, C: TIPOS.notaCreditoC };

// Documento del cliente.
export const DOCS = { cuit: 80, cuil: 86, dni: 96, sinIdentificar: 99 } as const;
export type TipoDoc = keyof typeof DOCS;

// Condición frente al IVA de quien recibe la factura (obligatoria desde 2025).
export const CONDICIONES_RECEPTOR = {
  consumidorFinal: { id: 5, t: "Consumidor final" },
  responsableInscripto: { id: 1, t: "Responsable inscripto" },
  monotributo: { id: 6, t: "Monotributista" },
  exento: { id: 4, t: "Exento" },
} as const;
export type CondicionReceptor = keyof typeof CONDICIONES_RECEPTOR;

// Condición de quien factura (el comercio).
export const CONDICIONES_EMISOR = { monotributo: "Responsable monotributo", exento: "IVA exento", responsable_inscripto: "IVA responsable inscripto" } as const;
export type CondicionEmisor = keyof typeof CONDICIONES_EMISOR;

// Qué letra corresponde: un responsable inscripto hace A a otro inscripto o a
// un monotributista y B al resto; los demás hacen siempre C.
export const letraPara = (emisor: CondicionEmisor, receptor: CondicionReceptor): Letra =>
  emisor !== "responsable_inscripto" ? "C" : receptor === "responsableInscripto" || receptor === "monotributo" ? "A" : "B";
