/**
 * PDF de expedientes de la demostración (datos ficticios) con el Edge instalado.
 *
 *   npm run imprimir                       # un caso de cada prioridad: C-0002 (Alta),
 *                                          # C-0006 (Media), C-0004 (Baja) y C-0005
 *                                          # (Información insuficiente)
 *   npm run imprimir -- demo-0007 --prefijo antes
 *
 * Deja los PDF en docs/diseno/capturas/ (fuera de Git) y dice cuántas páginas tiene cada
 * uno. Sale con código 1 si alguno pasa de 3 páginas. Para ver las páginas como imagen:
 * herramientas/pdf_a_png.ps1 (Windows).
 */
/* global process, console, window, PopStateEvent */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const MAXIMO_PAGINAS = 3;
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "..", "docs", "diseno", "capturas");
const puerto = 5180;

const argumentos = process.argv.slice(2);
const i = argumentos.indexOf("--prefijo");
const prefijo = i >= 0 ? argumentos.splice(i, 2)[1] : "expediente";
const casos = argumentos.length ? argumentos : ["demo-0002", "demo-0006", "demo-0004", "demo-0005"];

process.env.VITE_MODO_DEMO = "true";
await build({ root: raiz, logLevel: "warn" });
const servidor = await preview({ root: raiz, preview: { port: puerto, strictPort: true, host: "127.0.0.1" } });
const navegador = await chromium.launch({ channel: "msedge" });
mkdirSync(destino, { recursive: true });
console.log(`Edge ${navegador.version()}`);

try {
  const pagina = await (await navegador.newContext({ viewport: { width: 1366, height: 768 } })).newPage();
  pagina.on("pageerror", (e) => {
    console.log(`error: ${e.message}`);
    process.exitCode = 1;
  });
  await pagina.goto(`http://127.0.0.1:${puerto}/casos`);
  await pagina.getByLabel("Seudónimo de analista").fill("analista-01");
  await pagina.getByRole("button", { name: "Entrar" }).click();
  await pagina.getByRole("table").first().waitFor();
  for (const id of casos) {
    await pagina.evaluate((ruta) => {
      window.history.pushState({}, "", ruta);
      window.dispatchEvent(new PopStateEvent("popstate"));
    }, `/casos/${id}`);
    await pagina.getByRole("article").waitFor();
    await pagina.waitForTimeout(800);
    // Sin encabezados ni pies del navegador: el pie lo pone la hoja de estilos.
    const pdf = await pagina.pdf({ preferCSSPageSize: true, printBackground: true });
    const archivo = join(destino, `${prefijo}-${id}.pdf`);
    writeFileSync(archivo, pdf);
    const paginas = (pdf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
    console.log(`${id}: ${paginas} página(s) · ${archivo}`);
    if (paginas > MAXIMO_PAGINAS) process.exitCode = 1;
  }
} finally {
  await navegador.close();
  await new Promise((listo) => servidor.httpServer.close(listo));
}
