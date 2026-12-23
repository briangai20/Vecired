import { describe, expect, it } from "vitest";
import { aCampo, comprometido, deCampo, demorado, enLaCalle, mensajeEncargo, ordenar, paraCuando, renglonesEncargo, vueltoParaLlevar, type Encargo } from "./encargos";

const AHORA = new Date("2026-12-23T20:00:00-03:00");
const base: Encargo = {
  id: 1,
  numero: 7,
  tipo: "envio",
  estado: "anotado",
  nombre: "Ana López",
  telefono: "1122334455",
  direccion: "Mitre 123",
  cliente: null,
  para: "2026-12-23T21:00:00-03:00",
  nota: "sin sal",
  items: [
    { producto: 5, nombre: "Empanada", cantidad: 6, precio: 500 },
    { producto: 6, nombre: "Queso", cantidad: 0.25, precio: 8000, unidad: "kg" },
    { producto: null, nombre: "Envío", cantidad: 1, precio: 1000 },
  ],
  total: 6000,
  lista: null,
  medio: "efectivo",
  pagaCon: 10000,
  repartidor: null,
  cobrado: false,
  creado: "2026-12-23T19:50:00-03:00",
  salio: null,
  terminado: null,
};

describe("pedidos para llevar y con envío", () => {
  it("para cuándo", () => {
    expect(paraCuando(null, AHORA)).toBe("lo antes posible");
    expect(paraCuando(base.para, AHORA)).toBe("hoy 21:00");
    expect(paraCuando("2026-12-24T13:30:00-03:00", AHORA)).toBe("mañana 13:30");
    expect(paraCuando("2026-12-26T20:00:00-03:00", AHORA)).toBe("sáb 26/12 20:00");
  });
  it("el campo de fecha y hora va en hora argentina", () => {
    expect(aCampo("2026-12-24T00:30:00Z")).toBe("2026-12-23T21:30");
    expect(aCampo("2026-12-24T12:05:00Z")).toBe("2026-12-24T09:05");
    expect(deCampo("2026-12-23T21:30")).toBe("2026-12-23T21:30:00-03:00");
    expect(deCampo("")).toBeNull();
  });
  it("demorado: pasó la hora, o 45 minutos si no tiene", () => {
    expect(demorado(base, AHORA)).toBe(false);
    expect(demorado(base, new Date("2026-12-23T21:01:00-03:00"))).toBe(true);
    expect(demorado({ ...base, para: null }, new Date("2026-12-23T20:34:00-03:00"))).toBe(false);
    expect(demorado({ ...base, para: null }, new Date("2026-12-23T20:36:00-03:00"))).toBe(true);
    expect(demorado({ ...base, estado: "entregado" }, new Date("2026-12-24T21:00:00-03:00"))).toBe(false);
  });
  it("primero lo que se entrega antes", () => {
    const l = [base, { ...base, numero: 8, para: null }, { ...base, numero: 9, para: "2026-12-23T20:30:00-03:00" }];
    expect(ordenar(l).map((e) => e.numero)).toEqual([8, 9, 7]);
  });
  it("vuelto para llevar", () => {
    expect(vueltoParaLlevar(base)).toBe(4000);
    expect(vueltoParaLlevar({ ...base, cobrado: true })).toBeNull();
    expect(vueltoParaLlevar({ ...base, pagaCon: 6000 })).toBeNull();
    expect(vueltoParaLlevar({ ...base, medio: "transferencia" })).toBeNull();
  });
  it("lo que tiene que traer cada repartidor", () => {
    const l: Encargo[] = [
      { ...base, estado: "en_camino", repartidor: "Juan" },
      { ...base, estado: "en_camino", repartidor: "juan ", cobrado: true },
      { ...base, estado: "en_camino", repartidor: "Juan", medio: "transferencia" },
      { ...base, estado: "en_camino", repartidor: null, total: 100 },
      { ...base, estado: "listo", repartidor: "Juan" },
    ];
    expect(enLaCalle(l)).toEqual([
      { repartidor: "Juan", pedidos: 3, efectivo: 6000 },
      { repartidor: "Sin nombre", pedidos: 1, efectivo: 100 },
    ]);
  });
  it("lo prometido, sin lo ya cobrado ni lo cerrado", () => {
    expect(comprometido([base, { ...base, estado: "listo" }, { ...base, cobrado: true }, { ...base, estado: "cancelado" }])).toEqual({ 5: 12, 6: 0.5 });
  });
  it("los mensajes de WhatsApp", () => {
    const m = mensajeEncargo(base, "La Pizza", AHORA);
    expect(m).toContain("¡Hola Ana! Anotamos tu pedido en La Pizza");
    expect(m).toContain("Va a Mitre 123, hoy 21:00.");
    expect(mensajeEncargo({ ...base, estado: "en_camino", cobrado: true }, "La Pizza", AHORA)).toBe("¡Hola Ana! Tu pedido de La Pizza ya salió para Mitre 123.");
    expect(mensajeEncargo({ ...base, tipo: "retira", estado: "listo" }, "La Pizza", AHORA)).toContain("ya está listo para retirar. Son");
  });
  it("la comanda entra en el rollo y dice lo que hay que saber", () => {
    for (const ancho of [58, 80] as const) {
      const r = renglonesEncargo(base, "La Pizza", ancho, AHORA);
      for (const x of r) expect(x.texto.length).toBeLessThanOrEqual((ancho === 58 ? 32 : 48) / (x.grande ? 2 : 1));
      const t = r.map((x) => x.texto).join("\n");
      for (const que of ["Pedido 7", "CON ENVÍO", "Mitre 123", "sin sal", "Llevar vuelto"]) expect(t).toContain(que);
    }
    expect(renglonesEncargo({ ...base, cobrado: true }, "La Pizza", 80, AHORA).some((x) => x.texto === "YA ESTÁ PAGADO")).toBe(true);
  });
});
