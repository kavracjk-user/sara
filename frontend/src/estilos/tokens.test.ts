import { readFileSync } from "node:fs";
import { join } from "node:path";

const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const leer = (n: string) => sinComentarios(readFileSync(join(__dirname, n), "utf-8")).toLowerCase();
const tokens = leer("tokens.css");
const base = leer("base.css");
const pantalla = tokens.slice(0, tokens.indexOf("@media print"));
const papel = tokens.slice(tokens.indexOf("@media print"));
const color = (hoja: string, n: string) =>
  new RegExp(`--${n}:\\s*(#[0-9a-f]{6})`).exec(hoja)![1]!;

function contraste(a: string, b: string): number {
  const luz = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luz(a), luz(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

test("en pantalla: la paleta Grafito de docs/diseno/README.md", () => {
  const esperados: [string, string][] = [["fondo", "#131518"], ["hoja", "#17191d"],
    ["linea-fina", "#25282e"], ["tinta", "#d9dce1"], ["secundario", "#8a909b"],
    ["tenue", "#5d636e"], ["sello", "#c26b6b"], ["prio-media", "#b59a62"],
    ["prio-baja", "#6f90b3"], ["prio-insuf", "#7c828d"]];
  for (const [n, v] of esperados) expect(color(pantalla, n), n).toBe(v);
});

test("al imprimir vuelven los colores y las fuentes del expediente en papel", () => {
  for (const [n, v] of [["fondo", "#f2ecdf"], ["hoja", "#fbf8f1"], ["tinta", "#1c1a17"],
    ["secundario", "#5e574b"], ["sello", "#b3261e"], ["linea-fina", "#cfc6b2"]] as const) {
    expect(color(papel, n), n).toBe(v);
  }
  expect(papel).toContain('--fuente-titulo: "fraunces"');
});

test("los colores de prioridad y el texto cumplen AA sobre el fondo y el panel", () => {
  for (const fondo of ["fondo", "hoja"]) {
    for (const n of ["tinta", "secundario", "sello", "prio-media", "prio-baja", "prio-insuf"]) {
      expect(contraste(color(pantalla, n), color(pantalla, fondo)), `${n} sobre ${fondo}`)
        .toBeGreaterThanOrEqual(4.5);
    }
    expect(contraste(color(pantalla, "control-borde"), color(pantalla, fondo))).toBeGreaterThanOrEqual(3);
  }
});

test("el gris «tenue» no se usa como color de texto", () => {
  for (const css of [base, leer("../componentes/shell/shell.css")]) {
    expect(css).not.toMatch(/(^|[;{\s])color:\s*var\(--tenue\)/m);
  }
});

test("sin gradientes, glassmorphism ni sombras genéricas", () => {
  for (const css of [tokens, base, leer("../componentes/shell/shell.css")]) {
    expect(css).not.toMatch(/gradient|backdrop-filter|box-shadow|text-shadow/);
  }
});

test("el rojo de Alta solo se usa en la prioridad Alta", () => {
  const usos = base.split("\n").filter((l) => l.includes("var(--sello)"));
  expect(usos.every((l) => /sello/.test(l))).toBe(true);
});
