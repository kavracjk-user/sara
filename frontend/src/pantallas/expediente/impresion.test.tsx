/** El expediente en papel: agrupado de relacionadas, hora única de evidencias y la
 * versión que se monta al imprimir. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import type { DatoEvidencia, RelacionadaSalida } from "../../api/tipos";
import { ClienteDemo } from "../../demo/clienteDemo";
import {
  agruparRelacionadas, cadenaCss, fechaBolivia, horaUnica, motivoEnPapel, rangoHoras,
  reglasDePagina,
} from "./impresionModelo";

const rel = (id: number, cambios: Partial<RelacionadaSalida> = {}): RelacionadaSalida => ({
  id: String(id), regla_id: "5760", regla_nivel: 5, agente_nombre: "srv-bd",
  regla_descripcion: "sshd: authentication failed.", marca_tiempo: "2026-11-20T18:05:31Z", ...cambios,
});

test("relacionadas: agrupa con conteo y rango, y separa lo que es distinto", () => {
  const grupos = agruparRelacionadas([
    rel(1, { marca_tiempo: "2026-11-20T18:07:00Z" }), rel(2), rel(3, { marca_tiempo: null }),
    rel(4, { agente_nombre: "srv-web" }),
    rel(5, { regla_id: "5763", regla_nivel: 10 }),
    // Misma regla, otra firma: no se mezclan.
    rel(6, { regla_id: "86601", regla_nivel: 3, regla_descripcion: "Suricata: Alert - A" }),
    rel(7, { regla_id: "86601", regla_nivel: 3, regla_descripcion: "Suricata: Alert - B" }),
  ]);
  expect(grupos.map((g) => [g.regla_id, g.agente_nombre, g.total])).toEqual([
    ["5763", "srv-bd", 1], ["5760", "srv-bd", 3], ["5760", "srv-web", 1],
    ["86601", "srv-bd", 1], ["86601", "srv-bd", 1],
  ]);
  expect(grupos[1]).toMatchObject({ sinHora: 1, desde: "2026-11-20T18:05:31Z", hasta: "2026-11-20T18:07:00Z" });
  expect(agruparRelacionadas([])).toEqual([]);
  // Ninguna alerta se pierde al agrupar.
  expect(grupos.reduce((n, g) => n + g.total, 0)).toBe(7);
});

test("rango de horas: un día, dos días o sin hora", () => {
  expect(rangoHoras("2026-11-20T18:05:31Z", "2026-11-20T18:05:31Z")).toBe("2026-11-20 · 18:05:31–18:05:31 UTC");
  expect(rangoHoras("2026-11-20T23:59:00Z", "2026-11-21T00:01:00Z"))
    .toBe("2026-11-20 23:59:00 – 2026-11-21 00:01:00 UTC");
  expect(rangoHoras(null, null)).toBe("sin hora");
});

test("hora única de evidencias: solo si todas la traen y se lee igual", () => {
  const e = (obtenida_en: string | null | undefined) => ({ dato: "x", obtenida_en }) as DatoEvidencia;
  expect(horaUnica([e("2026-11-20T10:03:01.100Z"), e("2026-11-20T10:03:01.900+00:00")]))
    .toBe("2026-11-20 10:03:01 UTC");
  expect(horaUnica([e("2026-11-20T10:03:01Z"), e("2026-11-20T10:03:02Z")])).toBeNull();
  expect(horaUnica([e("2026-11-20T10:03:01Z"), e(null)])).toBeNull();
  expect(horaUnica([e(undefined), e(undefined)])).toBeNull();
  expect(horaUnica([])).toBeNull();
});

test("hora de Bolivia y pie de página seguro para CSS", () => {
  expect(fechaBolivia("2026-12-01T02:30:05Z")).toBe("2026-11-30 22:30:05 (hora de Bolivia, UTC-4)");
  expect(cadenaCss('a"} </style>\n\\b')).toBe('"a\\"}  /style  \\\\b"');
  const reglas = reglasDePagina("Expediente C-0002 · SARA sugiere; decide el analista");
  expect(reglas).toContain("size: A4; margin: 14mm 16mm;");
  expect(reglas).toContain('content: "Expediente C-0002 · SARA sugiere; decide el analista"');
  expect(reglas).toContain('counter(page) " de " counter(pages)');
});

async function abrir(numero: string, cliente = new ClienteDemo(() => Promise.resolve())) {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await u.click(await screen.findByRole("link", { name: numero }));
  await screen.findByRole("article");
}

const imprimir = () => act(() => {
  window.dispatchEvent(new Event("beforeprint"));
});
const papel = () => document.querySelector<HTMLElement>(".papel")!;
const bloque = (titulo: string) => within(papel()).getByText(titulo, { selector: "h2" }).closest("section")!;

test("la versión de papel solo existe mientras se imprime", async () => {
  await abrir("C-0002");
  expect(document.querySelector(".papel")).toBeNull();
  imprimir();
  expect(papel()).toHaveClass("solo-impresion");
  act(() => {
    window.dispatchEvent(new Event("afterprint"));
  });
  expect(document.querySelector(".papel")).toBeNull();
});

test("papel: título en español, original citado, hora una vez y sin códigos internos", async () => {
  await abrir("C-0002");
  imprimir();
  const hoja = papel();
  expect(hoja.querySelector("h1")).toHaveTextContent(/^Desde la misma dirección hubo varios accesos fallidos/);
  expect(hoja.querySelector(".papel__original")).toHaveTextContent("Descripción original de Wazuh:");
  expect(hoja.querySelector(".papel__original q"))
    .toHaveTextContent("Multiple authentication failures followed by a success.");
  expect(hoja.querySelector(".papel__impreso")).toHaveTextContent(/hora de Bolivia, UTC-4\).*UTC$/);
  expect(hoja.querySelectorAll(".sello--alta")).toHaveLength(1);
  expect(hoja.querySelector(".expediente__celda--caso")).not.toBeNull();
  expect(hoja.querySelector("style")!.textContent)
    .toContain("Expediente C-0002 · SARA sugiere; decide el analista");

  const evidencias = bloque("Evidencias y cadena de custodia");
  expect(evidencias).toHaveTextContent(/Todos los datos se obtuvieron el \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC\./);
  expect([...evidencias.querySelectorAll("th")].map((t) => t.textContent))
    .toEqual(["Ref.", "Dato", "Valor", "Origen"]);

  const pasos = bloque("Diligencias realizadas");
  expect(pasos.querySelectorAll("li")).toHaveLength(5);
  expect(pasos.textContent).not.toMatch(/P\d_[a-z]/);
  expect(pasos).toHaveTextContent("Buscar alertas relacionadas · Sin resultado");
  expect(pasos).toHaveTextContent("Eso no significa que sea inofensivo.");
  expect(pasos).toHaveTextContent("Indicadores extraídos: ip 198.51.100.21");

  const historial = bloque("Historial de decisiones");
  expect([...historial.querySelectorAll("th")].map((t) => t.textContent))
    .toEqual(["Decisión", "Motivo", "Hora (la primera es t1)", "Autor"]);
  expect(historial).toHaveTextContent(/Escalar.*Acceso correcto.*· t1.*analista-demo/);
  // La pantalla no cambia: conserva sus códigos y su columna «Obtenida».
  expect(screen.getByRole("article").textContent).toContain("P1_lectura_alerta");
});

test("papel: horas distintas van por fila, 5 grupos como máximo y sin decisión se dice", async () => {
  const demo = new ClienteDemo(() => Promise.resolve());
  const original = demo.obtenerCaso.bind(demo);
  demo.obtenerCaso = async (id: string) => {
    const caso = await original(id);
    return {
      ...caso,
      decisiones: [],
      evidencia: caso.evidencia.map((e, i) => (i ? e : { ...e, obtenida_en: "2026-11-20T09:00:00Z" })),
      alertas_relacionadas: Array.from({ length: 14 }, (_, i) => rel(i, { regla_id: `R${i % 7}` })),
      total_relacionadas: 60,
    };
  };
  await abrir("C-0001", demo);
  imprimir();
  const evidencias = bloque("Evidencias y cadena de custodia");
  expect(evidencias).not.toHaveTextContent("Todos los datos se obtuvieron");
  expect(within(evidencias).getByText("Obtenida")).toBeInTheDocument();
  expect(evidencias).toHaveTextContent("2026-11-20 09:00:00 UTC");

  const relacionadas = bloque("Alertas relacionadas");
  expect(relacionadas.querySelectorAll("li")).toHaveLength(5);
  expect(relacionadas.querySelector("li")).toHaveTextContent(
    "Regla R0 · nivel 5 · srv-bd · ×2 · 2026-11-20 · 18:05:31–18:05:31 UTC · sshd: authentication failed.");
  expect(relacionadas).toHaveTextContent("La búsqueda encontró 60; los grupos resumen las 14 con detalle.");
  expect(relacionadas).toHaveTextContent("y 2 grupos más (ver pantalla o exportación)");
  expect(bloque("Historial de decisiones")).toHaveTextContent("Sin decisión registrada del analista");
});

test("motivos en papel: códigos conocidos por su nombre", () => {
  expect(motivoEnPapel("Atención: hubo pasos fallidos (P4_alertas_relacionadas); no implica riesgo bajo."))
    .toBe("Atención: hubo pasos fallidos (Buscar alertas relacionadas); no implica riesgo bajo.");
  expect(motivoEnPapel("Atención: hubo pasos fallidos (P2_validacion); no implica riesgo bajo."))
    .toBe("Atención: hubo pasos fallidos (Validar los campos obligatorios); no implica riesgo bajo.");
  expect(motivoEnPapel("P1_lectura_alerta, P2_normalizacion, P3_indicadores y P4_catalogo_activos."))
    .toBe("Leer la alerta del índice, Normalizar la alerta, Extraer indicadores y Consultar el catálogo de activos.");
});

test("motivos en papel: un código desconocido o un texto sin códigos no cambian", () => {
  for (const motivo of [
    "Falló (P9_otro_paso).", "Falló (P4_alertas_relacionadas_v2).",
    "Falló XP1_lectura_alerta.", "Nivel de regla 12 => alerta de nivel Alto.", "",
  ]) expect(motivoEnPapel(motivo)).toBe(motivo);
});

test("el nombre reemplaza al código solo en el papel", async () => {
  await abrir("C-0006");
  imprimir();
  const motivos = (raiz: Element) => raiz.querySelector(".expediente__motivos")!.textContent;
  expect(motivos(papel())).toContain("(Buscar alertas relacionadas)");
  expect(motivos(papel())).not.toContain("P4_alertas_relacionadas");
  expect(motivos(screen.getByRole("article"))).toContain("P4_alertas_relacionadas");
});

/** Los bloques @media print de una hoja, sin comentarios. */
function reglasDePapel(...ruta: string[]): string[] {
  const css = readFileSync(join(__dirname, ...ruta), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
  const bloques: string[] = [];
  for (let i = css.indexOf("@media print"); i >= 0; i = css.indexOf("@media print", i + 1)) {
    let nivel = 0;
    for (let j = css.indexOf("{", i); j < css.length; j++) {
      if (css[j] === "{") nivel++;
      if (css[j] === "}" && --nivel === 0) {
        bloques.push(css.slice(css.indexOf("{", i) + 1, j));
        break;
      }
    }
  }
  return bloques.join("\n").match(/[^{}]+\{[^{}]*\}/g) ?? [];
}

const HOJAS = [["..", "..", "estilos", "base.css"], ["impresion.css"], ["expediente.css"]];

test.each([
  ["C-0002", "sello--alta", "Alta", "--sello"],
  ["C-0006", "sello--media", "Media", "--prio-media"],
  ["C-0004", "sello--baja", "Baja", "--prio-baja"],
  ["C-0005", "sello--insuficiente", "Información insuficiente", "--prio-insuf"],
])("%s en papel: clase %s, palabra y color de su token", async (numero, clase, palabra, token) => {
  await abrir(numero);
  imprimir();
  const sellos = papel().querySelectorAll(".sello");
  expect(sellos).toHaveLength(1);
  expect(sellos[0]).toHaveClass(clase);
  expect(sellos[0]).toHaveTextContent(palabra);
  expect(papel()).toHaveTextContent("Prioridad sugerida por SARA");
  const colores = HOJAS.flatMap((h) => reglasDePapel(...h))
    .filter((r) => r.split("{")[0]!.includes(`.${clase}`) && /(^|[{;\s])color\s*:/.test(r));
  expect(colores).toHaveLength(1);
  expect(colores[0]).toContain(`color: var(${token})`);
});

test("la prioridad en papel no lleva caja, giro ni fondo", () => {
  const delSello = HOJAS.flatMap((h) => reglasDePapel(...h))
    .filter((r) => /\.sello(?!\w)/.test(r.split("{")[0]!));
  expect(delSello.length).toBeGreaterThan(5);
  for (const regla of delSello) {
    expect(regla).not.toMatch(/[{;\s](border|outline|transform|rotate|background)[\w-]*\s*:/);
  }
});

