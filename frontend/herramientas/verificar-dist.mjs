/**
 * Comprueba que una carpeta compilada de la DEMOSTRACIÓN se puede publicar: es la demo
 * (banner de datos ficticios), no lleva claves, mapas de código ni archivos de entorno, y
 * no menciona la API real ni IP fuera de las ficticias de la demo.
 *
 *   node herramientas/verificar-dist.mjs [carpeta]      # por defecto: dist-demo
 *
 * Sale con código 1 si algo falla. No lee archivos .env ni imprime valores de variables.
 * Una IP o un correo desconocidos no son prueba de fuga: es una señal para revisar a mano.
 */
/* global process, console */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const carpeta = process.argv[2] ?? join(raiz, "dist-demo");

const TEXTO = new Set([".js", ".mjs", ".css", ".html", ".json", ".txt", ".svg", ".webmanifest", ".xml"]);
const PERMITIDAS = new Set([...TEXTO, ".woff", ".woff2", ".ico", ".png", ".jpg", ".jpeg", ".webp"]);
const NOMBRES_PERMITIDOS = new Set(["_redirects", "_headers"]);

function archivos(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? archivos(join(dir, e.name)) : [join(dir, e.name)]);
}

/** IP que aparecen en el código de la demo (datos ficticios): son las únicas admitidas. */
function ipsDeLaDemo() {
  const ips = new Set();
  const visitar = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const ruta = join(dir, e.name);
      if (e.isDirectory()) visitar(ruta);
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name)) {
        for (const m of readFileSync(ruta, "utf-8").matchAll(/\b(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})\b/g)) ips.add(m[1]);
      }
    }
  };
  visitar(join(raiz, "src", "demo"));
  return ips;
}

const fallos = [];
const avisos = [];
if (!existsSync(carpeta)) {
  console.error(`No existe ${carpeta}. Compila antes: npm run build:demo`);
  process.exit(1);
}

const todos = archivos(carpeta);
const textos = [];
for (const f of todos) {
  const rel = relative(carpeta, f).replace(/\\/g, "/");
  const nombre = rel.split("/").pop();
  const ext = extname(f).toLowerCase();
  if (/(^|\/)\.env/.test(rel) || /\.(map|py|md|pem|key|env|sql|log)$/i.test(rel)) {
    fallos.push(`archivo que no debe publicarse: ${rel}`);
  } else if (!PERMITIDAS.has(ext) && !NOMBRES_PERMITIDOS.has(nombre)) {
    fallos.push(`tipo de archivo inesperado: ${rel}`);
  }
  if (TEXTO.has(ext) || NOMBRES_PERMITIDOS.has(nombre)) textos.push([rel, readFileSync(f, "utf-8")]);
}

const unido = textos.map(([, t]) => t).join("\n");

// 1. Es la demostración: la marca que deja `npm run build:demo` y el rótulo de la interfaz.
// (El rótulo también está en el código del build real, por eso solo no basta.)
if (!textos.some(([rel, t]) => rel === "DEMO.txt" && t.includes("VITE_MODO_DEMO=true"))) {
  fallos.push("falta DEMO.txt: esta carpeta no salió de `npm run build:demo` (¿es el build de uso real?)");
}
if (!unido.includes("DATOS FICTICIOS DE DEMOSTRACIÓN")) {
  fallos.push("no aparece el rótulo «DATOS FICTICIOS DE DEMOSTRACIÓN»");
}

// 2. Sin sitios de la API real ni de servicios internos.
for (const [nombre, patron] of [
  // 8000 es el valor por defecto que lleva el código (configuracion.ts) y no revela nada.
  ["dirección local de una API (localhost/127.0.0.1 con puerto 8001 a 8099)", /(?:localhost|127\.0\.0\.1):80(?!00\b)\d\d/],
  ["puerto de PostgreSQL o del indexador (5432, 9200)", /(?:localhost|127\.0\.0\.1|\b10\.\d+\.\d+\.\d+):(?:5432|9200|55000|1514)\b/],
  ["URL de conexión a base de datos", /postgres(?:ql)?:\/\//i],
  ["referencia a archivos del repositorio que no se publican", /docs\/evidencias|lab\/wazuh|\.env\.local/],
]) {
  const m = patron.exec(unido);
  if (m) fallos.push(`${nombre}: «${m[0]}»`);
}

// 3. Sin credenciales conocidas.
const SECRETOS = [
  ["clave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["clave de AWS", /\bAKIA[0-9A-Z]{16}\b/],
  ["token JWT", /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/],
  ["token de GitHub", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/],
  ["clave estilo sk-", /\bsk-[A-Za-z0-9]{20,}\b/],
  ["asignación de clave o contraseña con valor literal",
    /\b(?:password|passwd|secret|api[_-]?key|token)["']?\s*[:=]\s*["'][A-Za-z0-9+/_\-=]{16,}["']/i],
  ["cadena hexadecimal larga (posible clave)", /["'][0-9a-f]{40,}["']/i],
];
for (const [nombre, patron] of SECRETOS) {
  const m = patron.exec(unido);
  if (m) fallos.push(`posible ${nombre} (${m[0].length} caracteres; empieza por «${m[0].slice(0, 6)}…»)`);
}

// 4. IP: solo las ficticias de la demo.
const admitidas = ipsDeLaDemo();
const extra = new Set();
for (const m of unido.matchAll(/(?<![\d.])(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})(?![\d.])/g)) {
  const partes = m[1].split(".").map(Number);
  if (partes.some((p) => p > 255) || admitidas.has(m[1])) continue;
  extra.add(m[1]);
}
if (extra.size) avisos.push(`IP que no están en src/demo (revisar a mano; pueden ser versiones): ${[...extra].join(", ")}`);

if (/localhost:8000\b/.test(unido)) {
  avisos.push("aparece «localhost:8000»: es el valor por defecto del código, no una API publicada.");
}

// 5. Correos.
const correos = new Set([...unido.matchAll(/[\w.+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/g)].map((m) => m[0]));
if (correos.size) avisos.push(`direcciones de correo (revisar): ${[...correos].join(", ")}`);

const peso = todos.reduce((n, f) => n + statSync(f).size, 0);
console.log(`Carpeta: ${relative(raiz, carpeta) || carpeta} · ${todos.length} archivos · ${(peso / 1024).toFixed(0)} KiB`);
console.log(`IP de la demo admitidas: ${[...admitidas].sort().join(", ")}`);
for (const a of avisos) console.log(`AVISO: ${a}`);
if (fallos.length) {
  for (const f of fallos) console.error(`FALLA: ${f}`);
  console.error("No publicar esta carpeta.");
  process.exit(1);
}
console.log("OK: es la demostración y no se encontraron claves, archivos de entorno ni direcciones reales.");
