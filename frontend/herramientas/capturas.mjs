/**
 * Capturas de las vistas en modo demostración (datos ficticios) y comprobación de que no
 * haya barra de desplazamiento horizontal. Usa el Microsoft Edge instalado (canal
 * «msedge»): no descarga navegadores.
 *
 *   npm run capturas                 # 6 vistas × 8 tamaños
 *   npm run capturas -- en-vivo      # solo las vistas nombradas
 *
 * Compila la demostración, la sirve en local y guarda en docs/diseno/capturas/ (fuera de
 * Git). Sale con código 1 si alguna vista desborda a lo ancho o da errores de consola.
 */
/* global process, console, window, document, PopStateEvent */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "..", "docs", "diseno", "capturas");
const puerto = 5179;

const VISTAS = {
  casos: "/casos",
  detalle: "/casos/demo-0001",
  "en-vivo": "/en-vivo",
  "como-funciona": "/como-funciona",
  evaluacion: "/evaluacion",
  exportacion: "/exportacion",
};
const TAMANOS = [[2560, 1440], [1920, 1080], [1536, 864], [1366, 768], [1280, 720],
  [1024, 768], [768, 1024], [390, 844]];
/** Solo se comprueba el ancho (límite inferior), sin guardar captura. */
const SOLO_ANCHO = [[360, 740]];

const pedidas = process.argv.slice(2);
const vistas = Object.entries(VISTAS).filter(([n]) => !pedidas.length || pedidas.includes(n));

process.env.VITE_MODO_DEMO = "true";
await build({ root: raiz, logLevel: "warn" });
const servidor = await preview({ root: raiz, preview: { port: puerto, strictPort: true, host: "127.0.0.1" } });
const navegador = await chromium.launch({ channel: "msedge" });
mkdirSync(destino, { recursive: true });

const resultados = [];
try {
  for (const [ancho, alto] of [...TAMANOS, ...SOLO_ANCHO]) {
    const guardar = TAMANOS.some(([a]) => a === ancho);
    const contexto = await navegador.newContext({
      viewport: { width: ancho, height: alto }, colorScheme: "dark",
      hasTouch: ancho < 768, locale: "es-BO",
    });
    const pagina = await contexto.newPage();
    const errores = [];
    pagina.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errores.push(m.text()));
    pagina.on("pageerror", (e) => errores.push(e.message));
    await pagina.goto(`http://127.0.0.1:${puerto}/casos`);
    await pagina.getByLabel("Seudónimo de analista").fill("analista-01");
    await pagina.getByRole("button", { name: "Entrar" }).click();
    await pagina.getByRole("table").first().waitFor();
    for (const [nombre, ruta] of vistas) {
      // Navegación dentro de la aplicación: la sesión vive solo en memoria.
      await pagina.evaluate((r) => {
        window.history.pushState({}, "", r);
        window.dispatchEvent(new PopStateEvent("popstate"));
        window.scrollTo(0, 0);
      }, ruta);
      await pagina.waitForTimeout(2200);
      const medidas = await pagina.evaluate(() => {
        const d = document.documentElement;
        return { sobra: d.scrollWidth - d.clientWidth, altoTotal: d.scrollHeight };
      });
      if (guardar) await pagina.screenshot({ path: join(destino, `${nombre}-${ancho}x${alto}.png`) });
      resultados.push({ vista: nombre, tamano: `${ancho}x${alto}`, ...medidas });
    }
    for (const e of new Set(errores)) console.log(`consola ${ancho}x${alto}: ${e}`);
    if (errores.length) process.exitCode = 1;
    await contexto.close();
  }
} finally {
  await navegador.close();
  await new Promise((listo) => servidor.httpServer.close(listo));
}

console.log("vista".padEnd(16), "tamaño".padEnd(11), "ancho".padEnd(14), "alto total");
for (const r of resultados) {
  const estado = r.sobra > 0 ? `SOBRAN ${r.sobra}px` : "ok";
  if (r.sobra > 0) process.exitCode = 1;
  console.log(r.vista.padEnd(16), r.tamano.padEnd(11), estado.padEnd(14), r.altoTotal);
}
