import { describe, expect, it } from "vitest";
import { mensajeReserva } from "./mensaje-reserva";

const c = { nombre: "La Aguja", direccion: "Independencia 1250" };
const r = (estado: string, producto_nombre: string) => ({ estado, producto_nombre, cantidad: 2, retiro: "hoy a la tarde" });

describe("mensajeReserva", () => {
  it("aceptada: qué, cuándo y dónde", () => {
    const m = mensajeReserva("Ana Pérez", c, [r("aceptada", "Hilo")]);
    expect(m).toContain("¡Hola Ana!");
    expect(m).toContain("Ya te separamos Hilo × 2. Retiralo hoy a la tarde en Independencia 1250.");
    expect(m).toContain("/reservas");
  });
  it("un pedido con de todo", () => {
    const m = mensajeReserva("Ana", c, [r("aceptada", "Hilo"), r("rechazada", "Botón"), r("alternativa", "Cierre")]);
    expect(m).toContain("No tenemos Botón × 2.");
    expect(m).toContain("No tenemos Cierre × 2, pero te ofrecemos otra opción");
  });
  it("todavía sin responder: no promete nada", () => {
    expect(mensajeReserva("Ana", c, [r("pendiente", "Hilo")])).toBe("¡Hola Ana! Te escribimos de La Aguja por tu reserva en VeciRed.\nReservaste Hilo × 2.");
  });
});
