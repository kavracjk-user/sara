/**
 * Comprueba que las cinco vistas cargan SIN errores de consola con los datos reales de la
 * API de demostración (puerto 8001; docs/demo.md). Es una prueba MANUAL: la clave la
 * escribe quien ejecuta el script, en el terminal y sin que se vea. No se guarda, no se
 * escribe en ningún archivo ni en el informe, y los mensajes de error se limpian por si la
 * contuvieran. El script no lee archivos .env.
 *
 *   npm run api-real                                  # API en http://127.0.0.1:8001
 *   npm run api-real -- --api=http://127.0.0.1:8002   # otra dirección
 *   npm run api-real -- --tema=claro                  # un solo tema (por defecto, los dos)
 *
 * Levanta la interfaz en http://localhost:5173 (el CORS del backend admite solo ese origen:
 * cierra cualquier otro servidor en ese puerto) y la recorre con el Microsoft Edge
 * instalado. Deja capturas e informe en docs/diseno/capturas/real/ (fuera de Git; las
 * capturas llevan datos reales de la base de demostración: no las compartas).
 * Sale con código 1 si alguna vista da errores de consola, de página o respuestas >= 400.
 */
/* global process, console, window, document, PopStateEvent, fetch, AbortSignal, URL */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "..", "docs", "diseno", "capturas", "real");
const args = process.argv.slice(2);
const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const api = (opcion("api") ?? "http://127.0.0.1:8001").replace(/\/+$/, "");
const temas = opcion("tema") ? [opcion("tema")] : ["oscuro", "claro"];
const TAMANOS = [[1280, 720], [768, 1024], [390, 844]];
const VISTAS = [["casos", "/casos"], ["en-vivo", "/en-vivo"], ["como-funciona", "/como-funciona"],
  ["evaluacion", "/evaluacion"]]; // «detalle» se abre desde el primer caso de la lista

/** Lee una línea sin mostrarla. */
function pedirClave() {
  return new Promise((resolver) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const original = rl._writeToOutput;
    process.stdout.write(`Clave de la API de demostración (no se ve al escribir): `);
    rl._writeToOutput = (t) => { if (t.includes("\n") || t.includes("\r")) original.call(rl, t); };
    rl.question("", (r) => { rl.close(); process.stdout.write("\n"); resolver(r.trim()); });
  });
}

let clave = (process.env.SARA_CLAVE_DEMO ?? "").trim();
if (!clave) clave = await pedirClave();
if (!clave) { console.error("Sin clave: no se puede continuar."); process.exit(2); }
const limpiar = (t) => String(t).split(clave).join("[clave]");

// La API tiene que responder antes de levantar nada (GET /salud no lleva la clave).
try {
  const r = await fetch(`${api}/salud`, { signal: AbortSignal.timeout(5000) });
  console.log(`GET ${api}/salud → ${r.status}`);
} catch (e) {
  console.error(`No responde ${api}: ${limpiar(e.message)}\nLevanta la API de demo (docs/demo.md) y repite.`);
  process.exit(2);
}

process.env.VITE_API_URL = api;
process.env.VITE_MODO_DEMO = "false";
const servidor = await createServer({
  root: raiz, logLevel: "error",
  server: { port: 5173, strictPort: true, host: "localhost" },
});
await servidor.listen();
const navegador = await chromium.launch({ channel: "msedge" });
mkdirSync(destino, { recursive: true });

const lineas = [`API: ${api} · ${new Date().toISOString()}`];
let fallos = 0;
try {
  for (const tema of temas) {
    for (const [ancho, alto] of TAMANOS) {
      const contexto = await navegador.newContext({
        viewport: { width: ancho, height: alto }, colorScheme: tema === "claro" ? "light" : "dark",
        hasTouch: ancho < 768, locale: "es-BO",
      });
      await contexto.addInitScript((t) => { try { window.localStorage.setItem("sara.tema", t); } catch { /* sin almacenamiento */ } }, tema);
      const pagina = await contexto.newPage();
      let vista = "entrada";
      const hallazgos = [];
      const anotar = (tipo, texto) => hallazgos.push(`${vista}: ${tipo}: ${limpiar(texto).slice(0, 200)}`);
      pagina.on("console", (m) => (m.type() === "error" || m.type() === "warning") && anotar("consola", m.text()));
      pagina.on("pageerror", (e) => anotar("página", e.message));
      pagina.on("response", (r) => { if (r.status() >= 400 && r.url().startsWith(api)) anotar("respuesta", `${r.status()} ${new URL(r.url()).pathname}`); });
      pagina.on("requestfailed", (r) => anotar("solicitud fallida", `${new URL(r.url()).pathname} ${r.failure()?.errorText ?? ""}`));

      await pagina.goto("http://localhost:5173/casos");
      await pagina.getByLabel("Seudónimo de analista").fill("analista-01");
      await pagina.getByLabel("Clave de API").fill(clave);
      await pagina.getByRole("button", { name: "Entrar" }).click();
      vista = "casos";
      const entro = await pagina.getByRole("table").first().waitFor({ timeout: 15000 }).then(() => true, () => false);
      if (!entro) {
        anotar("no entró", "la lista no apareció (¿clave incorrecta o API sin casos?)");
      } else {
        const abrir = async (nombre, ruta) => {
          vista = nombre;
          await pagina.evaluate((r) => {
            window.history.pushState({}, "", r);
            window.dispatchEvent(new PopStateEvent("popstate"));
            window.scrollTo(0, 0);
          }, ruta);
          await pagina.waitForTimeout(3500);
          await pagina.screenshot({ path: join(destino, `${nombre}-${tema}-${ancho}x${alto}.png`) });
          const sobra = await pagina.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          if (sobra > 0) anotar("desplazamiento horizontal", `sobran ${sobra}px`);
        };
        await abrir("casos", "/casos");
        const primero = await pagina.locator("a.lista__numero").first().getAttribute("href").catch(() => null);
        if (primero) await abrir("detalle", primero);
        else anotar("sin casos", "la lista no tiene ningún caso para abrir el expediente");
        for (const [nombre, ruta] of VISTAS.slice(1)) await abrir(nombre, ruta);
      }
      const unicos = [...new Set(hallazgos)];
      lineas.push(`${tema} ${ancho}x${alto}: ${unicos.length ? `${unicos.length} hallazgo(s)` : "sin errores"}`);
      for (const h of unicos) lineas.push(`  ${h}`);
      fallos += unicos.length;
      await contexto.close();
    }
  }
} finally {
  await navegador.close();
  await servidor.close();
}
lineas.push(fallos ? `RESULTADO: ${fallos} hallazgo(s)` : "RESULTADO: las vistas cargaron sin errores de consola ni respuestas >= 400");
console.log(lineas.join("\n"));
writeFileSync(join(destino, "_informe-api-real.txt"), lineas.join("\n") + "\n");
process.exitCode = fallos ? 1 : 0;
