import { readFileSync } from "node:fs";
import { join } from "node:path";

const leer = (n: string) =>
  readFileSync(join(__dirname, n), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");

/** Quita el bloque @media indicado (con sus llaves anidadas) y devuelve el resto. */
function sinBloque(css: string, cabecera: string): { dentro: string; fuera: string } {
  const i = css.indexOf(cabecera);
  expect(i, cabecera).toBeGreaterThanOrEqual(0);
  let nivel = 0;
  for (let j = css.indexOf("{", i); j < css.length; j++) {
    if (css[j] === "{") nivel++;
    if (css[j] === "}" && --nivel === 0) {
      return { dentro: css.slice(i, j + 1), fuera: css.slice(0, i) + css.slice(j + 1) };
    }
  }
  throw new Error("bloque sin cerrar");
}

test("las animaciones solo existen sin preferencia de movimiento reducido", () => {
  const { dentro, fuera } = sinBloque(leer("animacion.css"),
    "@media screen and (prefers-reduced-motion: no-preference)");
  expect(dentro).toContain("animation: estampar");
  expect(dentro).toContain("animation: aparecer");
  expect(fuera).not.toMatch(/animation(-delay)?\s*:/);
});

test("ningún otro estilo declara animaciones ni transiciones", () => {
  for (const n of ["expediente.css", "ruta.css", "../lista.css", "../../estilos/base.css",
    "../../demo/recorrido/recorrido.css", "../../componentes/como-funciona.css"]) {
    expect(leer(n), n).not.toMatch(/(animation|transition)\s*:/);
  }
});

test("al imprimir se ocultan cabecera, navegación, banner y formulario; no el historial", () => {
  const { dentro } = sinBloque(leer("impresion.css"), "@media print");
  const regla = /([^{}]+)\{\s*display: none !important;\s*\}/.exec(dentro)![1]!;
  const ocultos = regla.split(",").map((s) => s.trim());
  for (const s of [".cabecera", ".cabecera__nav", ".banner-demo", ".decision"]) {
    expect(ocultos).toContain(s);
  }
  expect(ocultos.some((s) => s.includes("historial"))).toBe(false);
  expect(ocultos).not.toContain(".expediente__panel");
  expect(dentro).toMatch(/\.papel tr, \.papel li, \.expediente__matriz-caja,[^{]*\{\s*break-inside: avoid;/);
  expect(dentro).toMatch(/\.papel h1, \.papel h2, \.papel h3 \{ break-after: avoid; \}/);
  expect(dentro).toContain("@page { size: A4; margin: 14mm 16mm; }");
  // La pantalla solo se oculta si la versión de papel llegó a montarse.
  expect(dentro).toContain(".pagina--expediente:has(> .papel) > .expediente { display: none !important; }");
  expect(dentro).toContain("@page");
});

test("las reglas de teléfono no se aplican al papel", () => {
  for (const n of ["expediente.css", "ruta.css", "../lista.css", "../../estilos/base.css",
    "../exportacion/exportacion.css", "../../componentes/shell/shell.css"]) {
    expect(leer(n), n).not.toMatch(/@media \(max-width/);
  }
});

