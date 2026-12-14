import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cifrar, descifrar, estadoDeOrden, firmaValida, medioDeVenta, nuevaReferencia, parPKCE, separarDireccion } from "./piezas";

describe("cifrado de las claves", () => {
  it("lo que se cifra se descifra igual, y cada vez sale distinto", () => {
    const a = cifrar("APP_USR-123", "secreto");
    expect(a).not.toContain("APP_USR");
    expect(cifrar("APP_USR-123", "secreto")).not.toBe(a);
    expect(descifrar(a, "secreto")).toBe("APP_USR-123");
  });
  it("con otra llave no se puede leer", () => {
    expect(() => descifrar(cifrar("x", "uno"), "otro")).toThrow();
  });
});

describe("PKCE", () => {
  it("el verificador tiene entre 43 y 128 caracteres", () => {
    const { verificador, desafio } = parPKCE();
    expect(verificador.length).toBeGreaterThanOrEqual(43);
    expect(verificador.length).toBeLessThanOrEqual(128);
    expect(desafio).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe("firma de los avisos", () => {
  const secreto = "clave-de-prueba";
  const firmar = (id: string, pedido: string, ts: string) => `ts=${ts},v1=${createHmac("sha256", secreto).update(`id:${id};request-id:${pedido};ts:${ts};`).digest("hex")}`;
  it("acepta la firma correcta (el id alfanumérico va en minúsculas)", () => {
    expect(firmaValida({ firma: firmar("ord01abc", "req-1", "1700000000"), pedido: "req-1", dataId: "ORD01ABC", secreto })).toBe(true);
  });
  it("rechaza una firma cambiada o sin firma", () => {
    expect(firmaValida({ firma: firmar("123", "req-1", "1700000000"), pedido: "req-2", dataId: "123", secreto })).toBe(false);
    expect(firmaValida({ firma: null, pedido: "req-1", dataId: "123", secreto })).toBe(false);
    expect(firmaValida({ firma: "ts=1", pedido: "req-1", dataId: "123", secreto })).toBe(false);
  });
});

describe("dirección de la sucursal", () => {
  it("separa calle, número y lo que sigue", () => {
    expect(separarDireccion("Av. Independencia 1250, Ingeniero Maschwitz")).toEqual({ calle: "Av. Independencia", numero: "1250", referencia: "" });
    expect(separarDireccion("Belgrano 45 local 3")).toEqual({ calle: "Belgrano", numero: "45", referencia: "local 3" });
    expect(separarDireccion("Ruta 26 km 4")).toEqual({ calle: "Ruta", numero: "26", referencia: "km 4" });
    expect(separarDireccion("Sin número")).toEqual({ calle: "Sin número", numero: "0", referencia: "" });
  });
});

describe("estado de la orden", () => {
  it("traduce los estados de Mercado Pago", () => {
    expect(estadoDeOrden("processed")).toBe("pagado");
    expect(estadoDeOrden("created")).toBe("creado");
    expect(estadoDeOrden("expired")).toBe("vencido");
    expect(estadoDeOrden("canceled")).toBe("cancelado");
    expect(estadoDeOrden(undefined)).toBe("creado");
  });
  it("la venta queda con el medio con que se pagó", () => {
    expect(medioDeVenta("credit_card")).toBe("credito");
    expect(medioDeVenta("debit_card")).toBe("debito");
    expect(medioDeVenta("account_money")).toBe("qr");
    expect(medioDeVenta(null)).toBe("qr");
  });
  it("la referencia es válida para Mercado Pago", () => {
    expect(nuevaReferencia(3)).toMatch(/^[A-Za-z0-9_-]{1,64}$/);
  });
});
