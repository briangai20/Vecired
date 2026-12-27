import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ARTICULOS, articulosPara, buscarAyuda, TEMAS } from "./ayuda";
import { MODULOS } from "./modulos";
import { SECCIONES } from "./secciones";

const primero = (q: string) => buscarAyuda(ARTICULOS, q).lista[0]?.id;

describe("centro de ayuda", () => {
  it("cada respuesta tiene su sección, su función y una pantalla que existe", () => {
    expect(new Set(ARTICULOS.map((a) => a.id)).size).toBe(ARTICULOS.length);
    for (const a of ARTICULOS) {
      const s = SECCIONES.find((x) => x.id === a.seccion);
      expect(s, a.id).toBeTruthy();
      expect(a.pasos.length, a.id).toBeGreaterThan(1);
      if (a.modulo) expect(MODULOS.some((m) => m.id === a.modulo), a.id).toBe(true);
      const ruta = a.href ?? s!.href;
      expect(existsSync(ruta === "/cuenta" ? "src/app/(sitio)/cuenta/page.tsx" : `src/app${ruta}/page.tsx`), `${a.id}: ${ruta}`).toBe(true);
    }
    for (const t of TEMAS) expect(ARTICULOS.some((a) => a.tema === t), t).toBe(true);
  });
  it("encuentra con las palabras de uno, con errores y con la pregunta entera", () => {
    expect(primero("fiado")).toBe("fiado");
    expect(primero("me equivoqué")).toBe("anular");
    expect(primero("¿Cómo hago para anular una venta?")).toBe("anular");
    expect(primero("empleados")).toBe("sumar-equipo");
    expect(primero("aumento")).toBe("subir-precios");
    expect(primero("presupueto")).toBe("presupuesto");
    expect(primero("ticketera")).toBe("impresora");
    expect(buscarAyuda(ARTICULOS, "xylofon").lista).toEqual([]);
    expect(buscarAyuda(ARTICULOS, " ").lista).toHaveLength(ARTICULOS.length);
  });
  it("no explica lo que la persona no puede usar, y avisa lo que está apagado", () => {
    const l = articulosPara(SECCIONES, (s) => (s.id === "caja" ? "sin-permiso" : s.id === "compras" ? "apagada" : "ok"), (m) => m !== "cambios");
    const de = (id: string) => l.find((a) => a.id === id);
    expect(de("cerrar-caja")).toBeUndefined();
    expect(de("compra")?.estado).toBe("apagada");
    expect(de("cambio")?.estado).toBe("apagada");
    expect(de("cobrar")).toMatchObject({ estado: "ok", href: "/panel/mostrador", abre: "Venta de mostrador" });
  });
});
