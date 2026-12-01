/**
 * Capturas de las vistas en modo demostración (datos ficticios), en los dos temas, y
 * comprobaciones automáticas: sin desplazamiento horizontal, sin errores de consola,
 * contraste del texto >= 4,5:1 (3:1 en texto grande) y, por debajo de 1280 px, menú
 * plegable que abre, queda entero dentro de la pantalla, oscurece el fondo, atrapa el
 * foco y cierra con Esc, con un clic fuera y con el botón. Usa el Microsoft Edge
 * instalado (canal «msedge»): no descarga navegadores.
 *
 *   npm run capturas                          # 5 vistas × 2 temas × 8 tamaños
 *   npm run capturas -- en-vivo casos         # solo las vistas nombradas
 *   npm run capturas -- --tema=claro          # solo un tema (oscuro | claro)
 *   npm run capturas -- --rapido              # solo 390, 768 y 1280 px
 *
 * Vistas: casos, detalle, en-vivo, como-funciona, evaluacion (y exportacion, solo si se
 * nombra). Compila la demostración en una carpeta temporal (no toca dist/), la sirve en
 * local y guarda en docs/diseno/capturas/ (fuera de Git). Sale con código 1 si algo falla.
 */
/* global process, console, window, document, PopStateEvent, getComputedStyle, SVGElement */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const destino = join(raiz, "..", "docs", "diseno", "capturas");
const temporal = join(raiz, "node_modules", ".cache", "sara-capturas");
const puerto = 5179;

const VISTAS = {
  casos: "/casos",
  detalle: "/casos/demo-0001",
  "en-vivo": "/en-vivo",
  "como-funciona": "/como-funciona",
  evaluacion: "/evaluacion",
  exportacion: "/exportacion",
};
const POR_DEFECTO = ["casos", "detalle", "en-vivo", "como-funciona", "evaluacion"];
const TAMANOS = [[2560, 1440], [1920, 1080], [1536, 864], [1366, 768], [1280, 720],
  [1024, 768], [768, 1024], [390, 844]];
const RAPIDOS = [[1280, 720], [768, 1024], [390, 844]];
/** Solo se comprueba el ancho (límite inferior), sin guardar captura. */
const SOLO_ANCHO = [[360, 740]];

const args = process.argv.slice(2);
const pedidas = args.filter((a) => !a.startsWith("--"));
const opcion = (n) => args.find((a) => a.startsWith(`--${n}=`))?.split("=")[1];
const rapido = args.includes("--rapido");
const temas = opcion("tema") ? [opcion("tema")] : ["oscuro", "claro"];
if (temas.some((t) => t !== "oscuro" && t !== "claro")) {
  console.error("--tema debe ser oscuro o claro");
  process.exit(2);
}
const vistas = Object.entries(VISTAS).filter(([n]) => (pedidas.length ? pedidas.includes(n) : POR_DEFECTO.includes(n)));
const tamanos = rapido ? RAPIDOS : TAMANOS;

process.env.VITE_MODO_DEMO = "true";
process.env.VITE_API_URL = "";
await build({ root: raiz, logLevel: "warn", build: { outDir: temporal, emptyOutDir: true } });
const servidor = await preview({
  root: raiz, build: { outDir: temporal }, preview: { port: puerto, strictPort: true, host: "127.0.0.1" },
});
const navegador = await chromium.launch({ channel: "msedge" });
mkdirSync(destino, { recursive: true });

/** En la página: elementos más anchos que la pantalla (fuera de zonas con su propio desplazamiento). */
function desbordes() {
  const ancho = document.documentElement.clientWidth;
  const propio = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const o = getComputedStyle(p).overflowX;
      if (o === "auto" || o === "scroll" || o === "hidden" || o === "clip") return true;
    }
    return false;
  };
  const nombre = (el) => el.tagName.toLowerCase() + (el.className && typeof el.className === "string"
    ? "." + el.className.trim().split(/\s+/).slice(0, 2).join(".") : "");
  const salida = [];
  for (const el of document.querySelectorAll("body *")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0 || getComputedStyle(el).position === "fixed") continue;
    if (r.right > ancho + 1 && !propio(el)) salida.push(`${nombre(el)} (+${Math.round(r.right - ancho)}px)`);
    if (salida.length >= 4) break;
  }
  return salida;
}

/** En la página: texto con contraste menor que el mínimo (4,5:1; 3:1 si es grande). */
function contrastes() {
  const analizar = (css) => {
    const m = /rgba?\(([^)]+)\)/.exec(css);
    if (!m) return null;
    const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 };
  };
  const mezcla = (f, fondo) => ({
    r: f.r * f.a + fondo.r * (1 - f.a), g: f.g * f.a + fondo.g * (1 - f.a),
    b: f.b * f.a + fondo.b * (1 - f.a), a: 1,
  });
  const luz = ({ r, g, b }) => {
    const c = [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const fondoDe = (el) => {
    const capas = [];
    for (let p = el; p; p = p.parentElement) {
      const c = analizar(getComputedStyle(p).backgroundColor);
      if (c && c.a > 0) { capas.push(c); if (c.a >= 0.99) break; }
    }
    let fondo = { r: 255, g: 255, b: 255, a: 1 };
    for (const c of capas.reverse()) fondo = mezcla(c, fondo);
    return fondo;
  };
  const opacidad = (el) => {
    let o = 1;
    for (let p = el; p; p = p.parentElement) o *= Number(getComputedStyle(p).opacity);
    return o;
  };
  const sinTexto = (el) => ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const fallos = [];
  for (const el of document.querySelectorAll("body *")) {
    if (sinTexto(el) || el.closest("[disabled], [aria-disabled='true'], .visualmente-oculto, script, style")) continue;
    const r = el.getBoundingClientRect();
    const e = getComputedStyle(el);
    if (r.width < 2 || r.height < 2 || e.visibility === "hidden" || e.display === "none") continue;
    const enSvg = el instanceof SVGElement;
    const fondo = fondoDe(enSvg ? el.ownerSVGElement ?? el.parentElement : el);
    const texto = analizar(enSvg ? e.fill : e.color);
    if (!texto) continue;
    const o = opacidad(el);
    const fte = mezcla({ ...texto, a: texto.a * o }, fondo);
    const [x, y] = [luz(fte), luz(fondo)].sort((a, b) => b - a);
    const razon = (x + 0.05) / (y + 0.05);
    const px = parseFloat(e.fontSize);
    const grande = px >= 24 || (px >= 18.66 && Number(e.fontWeight) >= 700);
    if (razon < (grande ? 3 : 4.5)) {
      const t = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ");
      fallos.push(`${el.tagName.toLowerCase()}${typeof el.className === "string" && el.className ? "." + el.className.trim().split(/\s+/)[0] : ""}`
        + ` «${t.slice(0, 28)}» ${razon.toFixed(2)}:1`);
    }
  }
  return [...new Set(fallos)].slice(0, 6);
}

const resultados = [];
const problemas = [];
try {
  for (const tema of temas) {
    for (const [ancho, alto] of [...tamanos, ...(rapido ? [] : SOLO_ANCHO)]) {
      const guardar = tamanos.some(([a]) => a === ancho);
      const contexto = await navegador.newContext({
        viewport: { width: ancho, height: alto }, colorScheme: tema === "claro" ? "light" : "dark",
        hasTouch: ancho < 768, locale: "es-BO",
      });
      await contexto.addInitScript((t) => { try { window.localStorage.setItem("sara.tema", t); } catch { /* sin almacenamiento */ } }, tema);
      const pagina = await contexto.newPage();
      const errores = [];
      pagina.on("console", (m) => (m.type() === "error" || m.type() === "warning") && errores.push(m.text()));
      pagina.on("pageerror", (e) => errores.push(e.message));
      await pagina.goto(`http://127.0.0.1:${puerto}/casos`);
      await pagina.getByLabel("Seudónimo de analista").fill("analista-01");
      await pagina.getByRole("button", { name: "Entrar" }).click();
      await pagina.getByRole("table").first().waitFor();
      const aplicado = await pagina.evaluate(() => document.documentElement.dataset.tema);
      if (aplicado !== tema) problemas.push(`${tema} ${ancho}: el tema aplicado es «${aplicado}»`);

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
        const quienes = medidas.sobra > 0 ? await pagina.evaluate(desbordes) : [];
        const bajos = (ancho === 1280 || ancho === 390) ? await pagina.evaluate(contrastes) : [];
        if (guardar) await pagina.screenshot({ path: join(destino, `${nombre}-${tema}-${ancho}x${alto}.png`) });
        resultados.push({ tema, vista: nombre, tamano: `${ancho}x${alto}`, ...medidas, quienes, bajos });
      }

      // Menú plegable: por debajo de 1280 px es un cajón que abre un botón.
      if (ancho < 1280) {
        await pagina.evaluate(() => {
          window.history.pushState({}, "", "/casos");
          window.dispatchEvent(new PopStateEvent("popstate"));
        });
        await pagina.waitForTimeout(600);
        const abrir = pagina.getByRole("button", { name: "Abrir el menú" });
        const verifica = [];
        if (!(await abrir.isVisible())) verifica.push("no hay botón «Abrir el menú»");
        else {
          await abrir.click();
          const cajon = pagina.getByRole("dialog", { name: "Menú" });
          await cajon.waitFor({ timeout: 3000 }).catch(() => verifica.push("el cajón no abre"));
          // Entra deslizándose (180 ms): se mide cuando ya no se mueve, no a mitad de camino.
          let previa = null;
          for (let i = 0; i < 30; i++) {
            const ahora = await cajon.boundingBox();
            if (ahora && previa && ahora.x === previa.x && ahora.width === previa.width) break;
            previa = ahora;
            await pagina.waitForTimeout(60);
          }
          const caja = await cajon.boundingBox();
          if (caja && (caja.x < -1 || caja.x + caja.width > ancho + 1 || caja.y < -1 || caja.y + caja.height > alto + 1)) {
            verifica.push("el cajón se sale de la pantalla");
          }
          const estado = await pagina.evaluate(() => ({
            sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
            velo: !!document.querySelector(".shell__velo"),
            fondoInerte: document.querySelector(".shell__principal")?.inert === true,
            focoDentro: !!document.activeElement?.closest(".menu--cajon"),
          }));
          if (estado.sobra > 0) verifica.push(`con el cajón abierto sobran ${estado.sobra}px a lo ancho`);
          if (!estado.velo) verifica.push("el cajón no oscurece el fondo");
          if (!estado.fondoInerte) verifica.push("el fondo sigue accesible con el cajón abierto");
          if (!estado.focoDentro) verifica.push("el foco no entra al cajón");
          // El foco queda atrapado: Tab no sale del cajón.
          for (let i = 0; i < 12; i++) {
            await pagina.keyboard.press("Tab");
            if (!(await pagina.evaluate(() => !!document.activeElement?.closest(".menu--cajon")))) {
              verifica.push("el foco sale del cajón con Tab");
              break;
            }
          }
          const pie = pagina.getByRole("group", { name: "Tema de la interfaz" });
          if (!(await pie.isVisible())) verifica.push("el selector de tema no se ve en el cajón");
          else {
            const cb = await pie.boundingBox();
            if (cb && cb.y + cb.height > alto + 1) verifica.push("el selector de tema queda fuera de la pantalla");
          }
          if (guardar) await pagina.screenshot({ path: join(destino, `menu-${tema}-${ancho}x${alto}.png`) });
          await pagina.keyboard.press("Escape");
          await cajon.waitFor({ state: "hidden", timeout: 3000 }).catch(() => verifica.push("Esc no cierra el cajón"));
          // Cerrado no existe en la página: ni el teclado ni un lector de pantalla lo alcanzan,
          // y el foco vuelve al botón que lo abrió.
          const cerrado = await pagina.evaluate(() => ({
            existe: !!document.querySelector(".menu--cajon, #menu-principal"),
            foco: document.activeElement?.getAttribute("aria-label"),
          }));
          if (cerrado.existe) verifica.push("el cajón cerrado sigue en la página");
          if (cerrado.foco !== "Abrir el menú") verifica.push("al cerrar, el foco no vuelve al botón");
          // Clic fuera (sobre el fondo oscurecido).
          await abrir.click();
          await cajon.waitFor({ timeout: 3000 }).catch(() => undefined);
          await pagina.waitForTimeout(300);
          await pagina.mouse.click(ancho - 3, alto - 3);
          await cajon.waitFor({ state: "hidden", timeout: 3000 }).catch(() => verifica.push("un clic fuera no cierra el cajón"));
        }
        for (const v of verifica) problemas.push(`${tema} ${ancho}: ${v}`);
      }

      for (const e of new Set(errores)) console.log(`consola ${tema} ${ancho}x${alto}: ${e}`);
      if (errores.length) process.exitCode = 1;
      await contexto.close();
    }
  }
} finally {
  await navegador.close();
  await new Promise((listo) => servidor.httpServer.close(listo));
}

const lineas = [];
lineas.push("tema".padEnd(7) + "vista".padEnd(16) + "tamaño".padEnd(11) + "ancho".padEnd(14) + "alto total");
for (const r of resultados) {
  const estado = r.sobra > 0 ? `SOBRAN ${r.sobra}px` : "ok";
  if (r.sobra > 0) process.exitCode = 1;
  lineas.push(r.tema.padEnd(7) + r.vista.padEnd(16) + r.tamano.padEnd(11) + estado.padEnd(14) + r.altoTotal);
  for (const q of r.quienes) lineas.push(`    desborda: ${q}`);
  for (const b of r.bajos) { lineas.push(`    contraste: ${b}`); process.exitCode = 1; }
}
for (const p of problemas) { lineas.push(`PROBLEMA: ${p}`); process.exitCode = 1; }
lineas.push(process.exitCode ? "RESULTADO: hay fallos (ver arriba)" : "RESULTADO: sin fallos");
console.log(lineas.join("\n"));
writeFileSync(join(destino, "_informe-capturas.txt"), lineas.join("\n") + "\n");
