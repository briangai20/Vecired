import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SeccionMenu } from "@/components/panel/menu-panel";
import { seccionConPartes, SECCIONES } from "./secciones";

const ruta = vi.hoisted(() => ({ actual: "/panel" }));
vi.mock("next/navigation", () => ({ usePathname: () => ruta.actual, useRouter: () => ({ push: () => {} }) }));

describe("secciones que van dentro de otra", () => {
  it("Productos y stock junta contar, pérdidas e historial; Ofertas junta promos y ofertas", () => {
    for (const id of ["productos", "historial"]) expect(seccionConPartes(id).map((s) => s.id)).toEqual(["productos", "conteo", "perdidas", "historial"]);
    for (const id of ["promos", "ofertas"]) expect(seccionConPartes(id).map((s) => s.id)).toEqual(["promos", "ofertas"]);
    expect(seccionConPartes("deudas").map((s) => s.id)).toEqual(["compras", "deudas"]);
    expect(seccionConPartes("ganancia").map((s) => s.id)).toEqual(["ganancia", "ganancia_mes"]);
  });
  it("no salen en el menú, que marca la sección que las contiene", async () => {
    const { MenuPanel } = await import("@/components/panel/menu-panel");
    const menu = (r: string) => {
      ruta.actual = r;
      return renderToStaticMarkup(createElement(MenuPanel, { secciones: SECCIONES.map((s) => ({ ...s, disponible: "ok" as const })) }));
    };
    const marcada = (html: string) => [...html.matchAll(/<a[^>]*>.*?<\/a>/g)].filter((m) => m[0].includes('aria-current="page"')).map((m) => m[0].match(/href="([^"]+)"/)?.[1]);
    expect(menu("/panel")).not.toMatch(/Historial de stock|Contar stock|Roturas y pérdidas|Promos del mostrador/);
    for (const r of ["/panel/productos", "/panel/historial", "/panel/conteo", "/panel/perdidas"]) expect(marcada(menu(r))).toEqual(["/panel/productos"]);
    for (const r of ["/panel/promos", "/panel/ofertas"]) expect(marcada(menu(r))).toEqual(["/panel/ofertas"]);
  });
});

describe("barra del celular", () => {
  const barra = async (secciones: SeccionMenu[]) => {
    const { BarraRapida } = await import("@/components/panel/menu-panel");
    ruta.actual = "/panel";
    return renderToStaticMarkup(createElement(BarraRapida, { secciones }));
  };
  const con = (aviso: (id: string) => number) => SECCIONES.map((s) => ({ ...s, disponible: "ok" as const, aviso: aviso(s.id) }));
  it("tiene cuatro accesos y Más, que suma lo pendiente de las otras secciones", async () => {
    const html = await barra(con((id) => (id === "reponer" ? 7 : id === "vencimientos" ? 2 : id === "preguntas" ? 3 : 0)));
    expect([...html.matchAll(/<a /g)]).toHaveLength(4);
    expect(html).toMatch(/>5<\/span><\/span>Más/);
  });
  it("Más está aunque haya un solo acceso", async () => {
    expect(await barra([{ ...SECCIONES[0], disponible: "ok" }])).toContain("Más");
  });
});
