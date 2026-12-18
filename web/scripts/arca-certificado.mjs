// Genera la clave privada y el pedido de certificado (CSR) de VeciRed para
// la factura electrónica de ARCA. Se corre UNA vez (y otra cuando venza el
// certificado, a los 2 años):
//
//   node scripts/arca-certificado.mjs 20123456789 C:\ruta\a\una\carpeta\segura
//
// Deja dos archivos en esa carpeta:
//   - vecired-arca.key: la clave privada. NO se comparte ni se sube al repo:
//     va (entera) en la variable ARCA_CLAVE_PRIVADA de Vercel y .env.local.
//   - vecired-arca.csr: el pedido. Se sube en ARCA → "Administración de
//     Certificados Digitales" (producción) o en "WSASS - Autogestión
//     Certificados Homologación" (pruebas). ARCA devuelve el certificado
//     (.crt), que va en ARCA_CERTIFICADO.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import forge from "node-forge";

const [cuit, carpeta] = process.argv.slice(2);
if (!/^\d{11}$/.test(cuit ?? "") || !carpeta) {
  console.error("Uso: node scripts/arca-certificado.mjs <CUIT de VeciRed, 11 números> <carpeta donde guardar>");
  process.exit(1);
}
if (!existsSync(carpeta)) mkdirSync(carpeta, { recursive: true });
const clave = join(carpeta, "vecired-arca.key");
if (existsSync(clave)) {
  console.error(`Ya hay una clave en ${clave}. Movela o borrala antes de generar otra (si la pisás, el certificado anterior deja de servir).`);
  process.exit(1);
}

const par = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
const csr = forge.pki.createCertificationRequest();
csr.publicKey = par.publicKey;
csr.setSubject([
  { shortName: "C", value: "AR" },
  { shortName: "O", value: "VeciRed" },
  { shortName: "CN", value: "vecired" },
  { name: "serialNumber", value: `CUIT ${cuit}` },
]);
csr.sign(par.privateKey, forge.md.sha256.create());

writeFileSync(clave, forge.pki.privateKeyToPem(par.privateKey), { mode: 0o600 });
writeFileSync(join(carpeta, "vecired-arca.csr"), forge.pki.certificationRequestToPem(csr));
console.log(`Listo. En ${carpeta}:\n  vecired-arca.key (secreta)\n  vecired-arca.csr (para subir a ARCA)`);
