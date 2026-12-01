/**
 * Entrega de la interfaz en un solo comando: lint, tipos, pruebas, build de uso real,
 * build de demostración con su verificación, capturas de las vistas en ambos temas y papel.
 * Guarda todo en docs/diseno/capturas/_verificacion.txt (fuera de Git). No usa la API real
 * ni ninguna clave.
 *
 *   npm run verificar
 *   npm run verificar -- --sin-capturas        # omite capturas y papel (los pasos lentos)
 */
/* global process, console */
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "..", "docs", "diseno", "capturas");
mkdirSync(destino, { recursive: true });
const informe = join(destino, "_verificacion.txt");
writeFileSync(informe, `Verificación ${new Date().toISOString()} · Node ${process.version}\n`);
const sinCapturas = process.argv.includes("--sin-capturas");

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const pasos = [
  ["lint", ["run", "lint"]],
  ["tipos", ["run", "typecheck"]],
  ["pruebas (Vitest)", ["test"]],
  ["build de uso real", ["run", "build"]],
  ["build de demostración + verificación", ["run", "build:demo"]],
  ...(sinCapturas ? [] : [
    ["capturas, temas y menú", ["run", "capturas"]],
    ["papel (PDF y tokens por tema)", ["run", "imprimir"]],
  ]),
];

const resumen = [];
for (const [nombre, argv] of pasos) {
  console.log(`\n=== ${nombre} ===`);
  const r = spawnSync(npm, argv, { cwd: raiz, encoding: "utf-8", shell: process.platform === "win32", maxBuffer: 64 * 1024 * 1024 });
  const salida = `${r.stdout ?? ""}${r.stderr ?? ""}`;
  process.stdout.write(salida.split("\n").slice(-25).join("\n"));
  appendFileSync(informe, `\n=== ${nombre} (código ${r.status}) ===\n${salida}\n`);
  resumen.push(`${r.status === 0 ? "OK   " : "FALLA"} ${nombre}`);
}
const texto = `\nRESUMEN\n${resumen.join("\n")}\n`;
console.log(texto);
appendFileSync(informe, texto);
console.log(`Informe completo: ${informe}`);
process.exitCode = resumen.some((l) => l.startsWith("FALLA")) ? 1 : 0;
