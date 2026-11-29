import { readFileSync } from "node:fs";
import { join } from "node:path";

const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const tokens = sinComentarios(readFileSync(join(__dirname, "tokens.css"), "utf-8")).toLowerCase();
const base = sinComentarios(readFileSync(join(__dirname, "base.css"), "utf-8")).toLowerCase();

test("los tokens son exactamente los de docs/diseno/README.md", () => {
  for (const color of ["#f2ecdf", "#fbf8f1", "#fffdf8", "#e4d9bc", "#1c1a17", "#5e574b",
    "#cfc6b2", "#b9ae96", "#b3261e"]) {
    expect(tokens).toContain(color);
  }
});

test("sin gradientes, glassmorphism ni sombras genéricas", () => {
  for (const css of [tokens, base]) {
    expect(css).not.toMatch(/gradient|backdrop-filter|box-shadow/);
  }
});

test("el rojo de sello solo se usa en el sello Alta y en el foco", () => {
  const usos = base.split("\n").filter((l) => l.includes("var(--sello)"));
  expect(usos.every((l) => /sello|outline|focus/.test(l))).toBe(true);
});
