import { describe, expect, it } from "vitest";
import { alcanzaPara, costoReceta, margenDe, seUsa, textoFaltantes, usos, type Insumo, type Receta } from "./recetas";

const lista: Insumo[] = [
  { id: 1, nombre: "Pan", unidad: "unidad", stock: 13, exacto: true, costo: 120 },
  { id: 2, nombre: "Jamón", unidad: "kg", stock: 0.24, exacto: true, costo: 10000 },
  { id: 3, nombre: "Harina", unidad: "kg", stock: 5, exacto: true, costo: 1000 },
  { id: 4, nombre: "Huevo", unidad: "unidad", stock: 3, exacto: true, costo: 200 },
  { id: 5, nombre: "Sal", unidad: "kg", stock: null, exacto: false, costo: null },
];
const insumos = new Map(lista.map((i) => [i.id, i]));
const sandwich: Receta = { producto: 9, forma: "venta", rinde: 1, items: [{ insumo: 1, cantidad: 1 }, { insumo: 2, cantidad: 0.08 }] };
const pan: Receta = { producto: 1, forma: "tanda", rinde: 10, items: [{ insumo: 3, cantidad: 1 }, { insumo: 4, cantidad: 1 }] };

describe("recetas", () => {
  it("lo que se usa: justo por peso y para arriba por unidad", () => {
    expect(seUsa(1, 10, 15, "kg")).toBe(1.5);
    expect(seUsa(1, 10, 15, "unidad")).toBe(2);
    expect(seUsa(12, 24, 24, "unidad")).toBe(12);
  });

  it("marca lo que falta para una tanda", () => {
    const u = usos(pan, 40, insumos);
    expect(u.map((x) => [x.usa, x.falta])).toEqual([[4, 0], [4, 1]]);
    expect(textoFaltantes(u)).toBe("Huevo (falta 1)");
    expect(textoFaltantes(usos(sandwich, 5, insumos))).toBe("Jamón (faltan 0,16 kg)");
  });

  it("el costo sale de los ingredientes y no se inventa si falta uno", () => {
    expect(costoReceta(pan.items, 10, insumos)).toEqual({ costo: 120, sinCosto: [] });
    expect(costoReceta(sandwich.items, 1, insumos).costo).toBe(920);
    expect(costoReceta([...pan.items, { insumo: 5, cantidad: 0.02 }], 10, insumos)).toEqual({ costo: null, sinCosto: ["Sal"] });
    expect(costoReceta([], 1, insumos).costo).toBeNull();
  });

  it("para cuántos alcanza y qué se termina primero", () => {
    expect(alcanzaPara(sandwich, insumos)).toEqual({ cuanto: 3, limita: "Jamón" });
    expect(alcanzaPara(pan, insumos)).toEqual({ cuanto: 30, limita: "Huevo" });
    expect(alcanzaPara({ rinde: 1, items: [{ insumo: 5, cantidad: 1 }] }, insumos)).toBeNull();
    expect(alcanzaPara({ rinde: 2, items: [{ insumo: 2, cantidad: 0.5 }] }, insumos, "kg")).toEqual({ cuanto: 0.96, limita: "Jamón" });
  });

  it("el margen sobre el precio", () => {
    expect(margenDe(4000, 920)).toBe(77);
    expect(margenDe(null, 920)).toBeNull();
    expect(margenDe(4000, null)).toBeNull();
  });
});
