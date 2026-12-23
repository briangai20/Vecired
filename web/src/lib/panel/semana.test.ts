import { describe, expect, it } from "vitest";
import { lunesDe, nombreSemana, sumarDias, textoSemana, type Semana } from "./semana";

describe("fechas de la semana", () => {
  it("lunesDe da el lunes de cualquier día", () => {
    expect(lunesDe("2026-12-04")).toBe("2026-11-30"); // viernes
    expect(lunesDe("2026-11-30")).toBe("2026-11-30"); // lunes
    expect(lunesDe("2026-12-06")).toBe("2026-11-30"); // domingo
  });
  it("sumarDias cruza meses y años", () => {
    expect(sumarDias("2026-12-28", 7)).toBe("2027-01-04");
    expect(sumarDias("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("nombreSemana muestra el mes una vez si no cambia", () => {
    expect(nombreSemana("2026-12-07")).toBe("del 7 al 13 de diciembre");
    expect(nombreSemana("2026-11-30")).toBe("del 30 de noviembre al 6 de diciembre");
  });
});

describe("textoSemana", () => {
  const s: Semana = {
    lunes: "2026-11-23",
    ventas: { total: 250000, cantidad: 40, devuelto: 0, anterior: 200000, cambio: 25 },
    porMedio: [
      { medio: "Efectivo", total: 150000 },
      { medio: "Transferencia", total: 100000 },
    ],
    ganancia: { total: 75000, margen: 30, sobre: 250000 },
    masVendidos: [{ nombre: "Pan", unidades: 30, unidad: "kg", total: 60000 }],
    reservas: { cantidad: 0, total: 0 },
    fiado: { fiadoSemana: 5000, cobradoSemana: 2000, teDeben: 12000, clientes: 1, viejos: 0, viejoTotal: 0 },
    caja: { cierres: 5, faltante: 0 },
    reponer: 1,
    quietos: 0,
    vencen: 0,
  };
  it("arma el resumen para WhatsApp", () => {
    expect(textoSemana(s, "Almacén Don Pepe")).toBe(
      [
        "*Almacén Don Pepe* · semana del 23 al 29 de noviembre",
        "",
        "Vendiste $ 250.000 en 40 ventas (+25% que la semana anterior).",
        "Efectivo: $ 150.000 · Transferencia: $ 100.000",
        "Ganancia estimada: $ 75.000 (30%).",
        "",
        "Lo más vendido:",
        "• Pan: 30 kg",
        "",
        "Te deben $ 12.000 (1 cliente).",
        "Para reponer: 1 producto.",
      ].join("\n"),
    );
  });
  it("una semana sin nada no deja renglones vacíos de más", () => {
    const vacia: Semana = { ...s, ventas: { total: 0, cantidad: 0, devuelto: 0, anterior: 0, cambio: null }, porMedio: [], ganancia: null, masVendidos: [], fiado: { ...s.fiado, teDeben: 0 }, reponer: 0 };
    expect(textoSemana(vacia, "X")).toBe("*X* · semana del 23 al 29 de noviembre\n\nVendiste $ 0 en 0 ventas.");
  });
  it("si hubo devoluciones dice cuánto se descontó", () => {
    const conDev: Semana = { ...s, ventas: { ...s.ventas, devuelto: 3500 } };
    expect(textoSemana(conDev, "X").split("\n")[3]).toBe("Ya descontadas las devoluciones: $ 3.500.");
  });
});
