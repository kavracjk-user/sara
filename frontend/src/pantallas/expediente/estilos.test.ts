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
