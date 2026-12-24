import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { seccionConPartes, SECCIONES } from "./secciones";

const ruta = vi.hoisted(() => ({ actual: "/panel" }));
vi.mock("next/navigation", () => ({ usePathname: () => ruta.actual }));

describe("secciones que van dentro de otra", () => {
  it("Productos y stock junta contar, pérdidas e historial; Ofertas junta promos y ofertas", () => {
    for (const id of ["productos", "historial"]) expect(seccionConPartes(id).map((s) => s.id)).toEqual(["productos", "conteo", "perdidas", "historial"]);
    for (const id of ["promos", "ofertas"]) expect(seccionConPartes(id).map((s) => s.id)).toEqual(["promos", "ofertas"]);
  });
  it("no salen en el menú, que marca la sección que las contiene", async () => {
    const { MenuPanel } = await import("@/components/panel/menu-panel");
    const menu = (r: string) => {
      ruta.actual = r;
      return renderToStaticMarkup(createElement(MenuPanel, { secciones: SECCIONES.map((s) => ({ ...s, disponible: "ok" as const })), forma: "lateral" }));
    };
    const marcada = (html: string) => [...html.matchAll(/<a[^>]*>.*?<\/a>/g)].filter((m) => m[0].includes('aria-current="page"')).map((m) => m[0].match(/href="([^"]+)"/)?.[1]);
    expect(menu("/panel")).not.toMatch(/Historial de stock|Contar stock|Roturas y pérdidas|Promos del mostrador/);
    for (const r of ["/panel/productos", "/panel/historial", "/panel/conteo", "/panel/perdidas"]) expect(marcada(menu(r))).toEqual(["/panel/productos"]);
    for (const r of ["/panel/promos", "/panel/ofertas"]) expect(marcada(menu(r))).toEqual(["/panel/ofertas"]);
  });
});
