import { describe, expect, it } from "vitest";
import { arreglarRelleno, buscarCorrigiendo, coincideExacto, conAcentos, correccionCreible, grafias, palabrasBuscadas, singular } from "./busqueda";

describe("singular", () => {
  it("saca el plural", () => {
    expect(singular("mascotas")).toBe("mascota");
    expect(singular("herrajes")).toBe("herraje");
    expect(singular("flores")).toBe("flor");
    expect(singular("electricidades")).toBe("electricidad");
    expect(singular("tornillos")).toBe("tornillo");
  });
  it("no toca palabras cortas ni las que no terminan en s", () => {
    expect(singular("gas")).toBe("gas");
    expect(singular("martillo")).toBe("martillo");
    expect(singular("4x40")).toBe("4x40");
  });
});

describe("palabrasBuscadas", () => {
  it("encuentra el singular y el plural", () => {
    const b = palabrasBuscadas("Mascotas");
    expect(coincideExacto("PetSociety Mascota", b)).toBe(true);
    expect(coincideExacto("PetSociety MASCOTAS", b)).toBe(true);
    expect(coincideExacto("Tornillos 4x40 (x100)", palabrasBuscadas("tornillo 4x40"))).toBe(true);
  });
  it("saca las palabras de relleno", () => {
    expect(palabrasBuscadas("alimento para perros")).toEqual(["alimento", "perro"]);
  });
});

describe("buscarCorrigiendo", () => {
  const lista = ["Martillo de carpintero 500 g", "Tornillos 4x40", "Tornillos 4x50", "Alimento para perros 779123456", "Yerba Playadito 1 kg"];
  const buscar = (q: string) => buscarCorrigiendo(lista, (x) => x, q);
  it("sin nada escrito devuelve todo", () => {
    expect(buscar("  ")).toEqual({ lista, aprox: false, corregida: null });
  });
  it("si hay algo tal cual, no corrige", () => {
    expect(buscar("tornillo")).toEqual({ lista: ["Tornillos 4x40", "Tornillos 4x50"], aprox: false, corregida: null });
  });
  it("corrige los errores de tipeo", () => {
    const r = buscar("martiyo");
    expect(r.lista).toEqual(["Martillo de carpintero 500 g"]);
    expect(r.aprox).toBe(true);
    expect(r.corregida).toBe("martillo");
  });
  it("los números no se corrigen", () => {
    expect(buscar("779123457").lista).toEqual([]);
    expect(buscar("tornilo 4x40").lista).toEqual(["Tornillos 4x40"]);
    expect(buscar("tornilo 4x60").lista).toEqual([]);
  });
  it("si no hay nada parecido, no inventa", () => {
    expect(buscar("heladera")).toEqual({ lista: [], aprox: false, corregida: null });
  });
});

describe("palabras de relleno mal escritas y búsquedas a medias", () => {
  const lista = ["Juguete para gato", "Juguete interactivo", "Arnés para gatos estampado", "Rascador con hierba gatuna", "Collar para perro talle 4", "Vara de pesca"];
  const buscar = (q: string) => buscarCorrigiendo(lista, (x) => x, q);
  it("entiende un «para» o un «con» mal escrito", () => {
    for (const q of ["jjuguete psra gato", "juguete pra gato", "jugete oara gato"]) {
      expect(buscar(q)).toEqual({ lista: ["Juguete para gato"], aprox: true, corregida: "juguete para gato" });
    }
    expect(buscar("rascador cn hierba").lista).toEqual(["Rascador con hierba gatuna"]);
  });
  it("si falta una palabra, muestra lo más parecido sin decir que es eso", () => {
    expect(buscar("juguete rojo para gato")).toEqual({ lista: ["Juguete para gato"], aprox: true, corregida: null });
  });
  it("una palabra que existe no se toma como relleno", () => {
    expect(buscar("vara").lista).toEqual(["Vara de pesca"]);
  });
  it("los números siguen teniendo que estar", () => {
    expect(buscar("collar psra perro 4").lista).toEqual(["Collar para perro talle 4"]);
    expect(buscar("collar psra perro 5").lista).toEqual([]);
  });
  it("arreglarRelleno", () => {
    expect(arreglarRelleno("juguete psra gato")).toBe("juguete para gato");
    expect(arreglarRelleno("juguete para gato")).toBeNull();
  });
});

describe("la corrección sale con ñ y acentos", () => {
  it("como están en el producto", () => {
    const r = buscarCorrigiendo(["Guante para baño", "Caña interactiva", "Lámpara led"], (x) => x, "guamte pra bano");
    expect(r.corregida).toBe("guante para baño");
    expect(buscarCorrigiendo(["Lámpara led"], (x) => x, "lanpara").corregida).toBe("lámpara");
  });
  it("o como los puso quien busca, sin inventar", () => {
    expect(conAcentos("guante bano", ["guamte baño"])).toBe("guante baño");
    expect(conAcentos("martillo", ["Martillo"])).toBe("martillo");
  });
});

describe("palabras escritas como suenan", () => {
  const lista = ["Collar de cuero", "Cepillo doble", "Hueso con soga", "Llave de luz", "Jabón", "Shampoo", "Correa extensible", "Caja 4x40"];
  const buscar = (q: string) => buscarCorrigiendo(lista, (x) => x, q);
  it("las entiende y las corrige", () => {
    const casos = { kolar: "collar", sepiyo: "cepillo", uezo: "hueso", yave: "llave", gavon: "jabón", champu: "shampoo", korea: "correa", lus: "luz" };
    for (const [mal, bien] of Object.entries(casos)) expect([mal, buscar(mal).corregida]).toEqual([mal, bien]);
  });
  it("no mezcla palabras distintas ni toca los números", () => {
    for (const q of ["mesa", "silla", "perro", "vaso", "heladera", "zapato", "tijera"]) expect([q, buscar(q).lista]).toEqual([q, []]);
    expect(buscar("kaja 4x50").lista).toEqual([]);
    expect(buscar("kaja 4x40").lista).toEqual(["Caja 4x40"]);
  });
  it("arma las otras formas de escribir para la base", () => {
    expect(grafias("uezo")).toContain("hueso");
    expect(grafias("sepiyo")).toContain("cepillo");
    expect(grafias("kolar")).toContain("collar");
    expect(grafias("4x40")).toEqual(["4x40"]);
  });
});

describe("lo que corrige la base", () => {
  it("se queda solo con lo que se parece de verdad", () => {
    expect(correccionCreible("heladera", "madera")).toBeNull();
    expect(correccionCreible("martiyo", "martillo")).toBe("martillo");
    expect(correccionCreible("Cillar rojo", "collar rojo")).toBe("collar rojo");
    expect(correccionCreible("heladera cillar", "madera collar")).toBe("heladera collar");
    expect(correccionCreible("shampu", "shampoo")).toBe("shampoo");
    expect(correccionCreible("tornillo 4x50", "tornillo 4x40")).toBeNull();
  });
});
