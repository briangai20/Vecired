import { describe, expect, it } from "vitest";
import { esRuido } from "./reportar-error";

describe("esRuido", () => {
  it("no avisa cuando el navegador no puede dibujar el mapa", () => {
    expect(esRuido("WebGL2 is required to display this map. We are sorry, but it seems that your browser does not support WebGL2")).toBe(true);
  });
  it("sigue avisando los demás errores, también los del mapa", () => {
    expect(esRuido("Cannot read properties of undefined (reading 'lat')")).toBe(false);
    expect(esRuido("Failed to load chunk maplibre-gl")).toBe(false);
  });
});
