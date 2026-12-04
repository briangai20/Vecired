import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Pruebas de las cuentas (caja, fiado, precios, semana...): `npm test`.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  test: { include: ["src/**/*.test.ts"], environment: "node", env: { TZ: "America/Argentina/Buenos_Aires" } },
});
