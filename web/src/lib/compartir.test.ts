import { describe, expect, it, vi } from "vitest";
import { compartir } from "./compartir";

const d = { titulo: "Hilo", texto: "Mirá Hilo en VeciRed", url: "https://vecired.com.ar/producto/4" };
const falla = (nombre: string) => () => Promise.reject(Object.assign(new Error("x"), { name: nombre }));

describe("compartir", () => {
  it("en el celular abre el menú y no copia", async () => {
    const share = vi.fn(async () => {});
    const copiar = vi.fn(async () => {});
    expect(await compartir(d, { tactil: true, share, copiar })).toBe("compartido");
    expect(share).toHaveBeenCalledWith({ title: d.titulo, text: d.texto, url: d.url });
    expect(copiar).not.toHaveBeenCalled();
  });
  it("si cierra el menú no copia nada", async () => {
    const copiar = vi.fn(async () => {});
    expect(await compartir(d, { tactil: true, share: falla("AbortError"), copiar })).toBe("compartido");
    expect(copiar).not.toHaveBeenCalled();
  });
  it("en la compu, o si el menú falla, copia el enlace", async () => {
    const copiar = vi.fn(async () => {});
    expect(await compartir(d, { tactil: false, share: async () => {}, copiar })).toBe("copiado");
    expect(await compartir(d, { tactil: true, share: falla("NotAllowedError"), copiar })).toBe("copiado");
    expect(copiar).toHaveBeenCalledWith(d.url);
  });
  it("avisa si no se pudo copiar", async () => {
    expect(await compartir(d, { tactil: false })).toBe("error");
    expect(await compartir(d, { tactil: false, copiar: falla("NotAllowedError") })).toBe("error");
  });
});
