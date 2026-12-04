import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { esFaltaDeConexion, leerPendientes, marcarPendiente, sacarPendiente, sumarPendiente, type Pendiente } from "./ventas-pendientes";

// Un navegador mínimo: localStorage en memoria y eventos.
beforeEach(() => {
  const datos = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => datos.get(k) ?? null, setItem: (k: string, v: string) => datos.set(k, v), removeItem: (k: string) => datos.delete(k) });
  vi.stubGlobal("window", { dispatchEvent: () => true, addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("StorageEvent", class extends Event {});
  vi.stubGlobal("navigator", { onLine: true });
});
afterEach(() => vi.unstubAllGlobals());

const venta = (id: string, total = 1000): Pendiente => ({ id, comercio: 3, items: [], medio: "efectivo", cliente: null, clienteNombre: null, total, creada: "2026-12-04T15:00:00Z", dudosa: false });

describe("ventas guardadas sin internet", () => {
  it("se suman, se marcan y se sacan", () => {
    expect(leerPendientes()).toEqual([]);
    sumarPendiente(venta("a"));
    sumarPendiente(venta("b", 500));
    expect(leerPendientes().map((p) => p.id)).toEqual(["a", "b"]);
    marcarPendiente("a", { dudosa: true });
    expect(leerPendientes()[0].dudosa).toBe(true);
    sacarPendiente("a");
    expect(leerPendientes()).toEqual([venta("b", 500)]);
    sacarPendiente("b");
    expect(localStorage.getItem("vecired-ventas-pendientes")).toBeNull();
  });
  it("devuelve la misma lista mientras no cambie (para que React no redibuje)", () => {
    sumarPendiente(venta("a"));
    expect(leerPendientes()).toBe(leerPendientes());
  });
  it("si lo guardado está roto no se cae", () => {
    localStorage.setItem("vecired-ventas-pendientes", "{roto");
    expect(leerPendientes()).toEqual([]);
  });
});

describe("esFaltaDeConexion", () => {
  it("reconoce cortes de red", () => {
    expect(esFaltaDeConexion(new TypeError("Failed to fetch"))).toBe(true);
    expect(esFaltaDeConexion(new Error("NetworkError when attempting to fetch resource"))).toBe(true);
  });
  it("no confunde un rechazo del servidor con un corte", () => {
    expect(esFaltaDeConexion(new Error("No hay stock suficiente"))).toBe(false);
  });
  it("sin conexión, cualquier error es por la conexión", () => {
    vi.stubGlobal("navigator", { onLine: false });
    expect(esFaltaDeConexion(new Error("lo que sea"))).toBe(true);
  });
});
