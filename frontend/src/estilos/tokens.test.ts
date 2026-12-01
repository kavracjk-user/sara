import { readFileSync } from "node:fs";
import { join } from "node:path";

const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
const leer = (n: string) => sinComentarios(readFileSync(join(__dirname, n), "utf-8")).toLowerCase();
const tokens = leer("tokens.css");
const base = leer("base.css");
const inicioClaro = tokens.indexOf(':root[data-tema="claro"]');
const pantalla = tokens.slice(0, inicioClaro);
const claro = tokens.slice(inicioClaro, tokens.indexOf("@media print"));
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

const BLANCO = "#ffffff";

function tono(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}

test("papel: Media, Baja e Insuficiente se oscurecen a 4,5:1 sobre blanco y Alta no cambia", () => {
  for (const n of ["prio-media", "prio-baja", "prio-insuf"]) {
    const enPapel = color(papel, n);
    expect(contraste(enPapel, BLANCO), `${n} sobre blanco`).toBeGreaterThanOrEqual(4.5);
    expect(contraste(enPapel, color(papel, "hoja")), `${n} sobre la hoja`).toBeGreaterThanOrEqual(4.5);
    expect(contraste(enPapel, color(papel, "fondo")), `${n} sobre el fondo`).toBeGreaterThanOrEqual(4.5);
    // Conserva el tono (±6°) del color de pantalla: solo se oscurece.
    const dif = Math.abs(tono(enPapel) - tono(color(pantalla, n)));
    expect(Math.min(dif, 360 - dif), `${n}: tono`).toBeLessThanOrEqual(6);
  }
  expect(color(papel, "sello")).toBe("#b3261e");
  expect(contraste(color(papel, "sello"), BLANCO)).toBeGreaterThanOrEqual(4.5);
});

test("papel: el bloque pisa también al tema claro y no cambia la pantalla", () => {
  expect(papel).toMatch(/:root,\s*:root\[data-tema\]\s*\{/);
  expect(pantalla).toContain("--prio-media: #b59a62");
  expect(color(pantalla, "prio-baja")).toBe("#6f90b3");
  expect(color(pantalla, "prio-insuf")).toBe("#7c828d");
});

test("tema claro: define los mismos tokens de color que el oscuro", () => {
  const nombres = (hoja: string) => new Set([...hoja.matchAll(/--([a-z-]+):\s*(?:#|rgb)/g)].map((m) => m[1]!));
  const oscuro = nombres(pantalla.slice(0, pantalla.indexOf("@media")));
  const luz = nombres(claro);
  for (const n of oscuro) expect(luz.has(n), `falta --${n} en el tema claro`).toBe(true);
});

test("tema claro: el texto llega a 4,5:1 sobre fondo, hoja, formulario y realce", () => {
  const fondos = ["fondo", "hoja", "formulario", "manila"];
  for (const fondo of fondos) {
    for (const n of ["tinta", "secundario", "sello", "prio-media", "prio-baja", "prio-insuf"]) {
      expect(contraste(color(claro, n), color(claro, fondo)), `${n} sobre ${fondo}`)
        .toBeGreaterThanOrEqual(4.5);
    }
  }
  for (const fondo of ["fondo", "hoja", "formulario"]) {
    expect(contraste(color(claro, "control-borde"), color(claro, fondo)), `borde sobre ${fondo}`)
      .toBeGreaterThanOrEqual(3);
  }
  expect(contraste(color(claro, "tinta"), color(claro, "aviso-fondo"))).toBeGreaterThanOrEqual(4.5);
  for (const fondo of ["fondo", "hoja", "aviso-fondo"]) {
    expect(contraste(color(claro, "aviso-borde"), color(claro, fondo)), `aviso sobre ${fondo}`)
      .toBeGreaterThanOrEqual(4.5);
  }
  expect(contraste(color(claro, "hoja"), color(claro, "tinta"))).toBeGreaterThanOrEqual(4.5); // botón
});

test("tema claro: Alta es roja y solo Alta; Media ocre, Baja azulada, Insuficiente gris", () => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color(claro, "sello").slice(i, i + 2), 16)) as [number, number, number];
  expect(r).toBeGreaterThan(g * 3);
  expect(r).toBeGreaterThan(b * 3);
  const media = tono(color(claro, "prio-media")), baja = tono(color(claro, "prio-baja"));
  expect(media).toBeGreaterThan(30);
  expect(media).toBeLessThan(55); // ocre
  expect(baja).toBeGreaterThan(190);
  expect(baja).toBeLessThan(230); // azul grisáceo
  expect(new Set(["sello", "prio-media", "prio-baja", "prio-insuf"].map((n) => color(claro, n))).size).toBe(4);
});
