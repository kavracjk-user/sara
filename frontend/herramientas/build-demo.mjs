/**
 * Compila la DEMOSTRACIÓN pública (datos ficticios, sin inicio de sesión real) en
 * `dist-demo/`, una carpeta distinta de `dist/` para no publicar por error el build real,
 * y la verifica. Es lo que ejecutan Vercel o Netlify (docs/demo.md, «Demo pública»).
 *
 *   npm run build:demo
 *
 * Las variables del proceso mandan sobre cualquier .env.local: VITE_MODO_DEMO=true y
 * VITE_API_URL vacía, así que ninguna dirección de la API real entra en el paquete.
 */
/* global process, console */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const salida = join(raiz, "dist-demo");

const tipos = spawnSync(process.execPath, [join(raiz, "node_modules", "typescript", "bin", "tsc"), "--noEmit"],
  { cwd: raiz, stdio: "inherit" });
if (tipos.status !== 0) process.exit(tipos.status ?? 1);

process.env.VITE_MODO_DEMO = "true";
process.env.VITE_API_URL = "";
await build({ root: raiz, logLevel: "warn", build: { outDir: salida, emptyOutDir: true, sourcemap: false } });

// Marca de que esta carpeta es la demostración (la comprueba verificar-dist.mjs).
writeFileSync(join(salida, "DEMO.txt"),
  "Build de demostración de SARA: datos ficticios, sin API ni claves (VITE_MODO_DEMO=true).\n");

const verificacion = spawnSync(process.execPath, [join(raiz, "herramientas", "verificar-dist.mjs"), salida],
  { cwd: raiz, stdio: "inherit" });
if (verificacion.status !== 0) {
  console.error("El build de demostración no pasó la verificación.");
  process.exit(verificacion.status ?? 1);
}
