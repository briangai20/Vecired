// El lector de códigos de barras (barcode-detector, para los navegadores que no
// traen uno, como el de iPhone) carga un archivo .wasm aparte. Por defecto lo
// baja de un CDN de afuera; lo servimos nosotros desde public/lector/<versión>/
// (la versión va en la ruta para que el navegador no use uno viejo guardado).
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";

const { version } = JSON.parse(readFileSync("node_modules/zxing-wasm/package.json", "utf8"));
rmSync("public/lector", { recursive: true, force: true });
mkdirSync(`public/lector/${version}`, { recursive: true });
copyFileSync("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm", `public/lector/${version}/zxing_reader.wasm`);
console.log(`Lector de códigos copiado a public/lector/${version}/`);
