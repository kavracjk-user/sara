/** Las vistas con datos de demo y con respuestas simuladas de la API; y la Evaluación. */
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { App } from "../App";
import type { ExpedienteSalida, ListaCasos } from "../api/tipos";
import { ClienteDemo } from "../demo/clienteDemo";
import { EVALUACION_EJEMPLO } from "../demo/evaluacionEjemplo";
import { clienteSimulado, entrar, leerJson } from "../test/apiSimulada";
import { duracion, porEquipo, porHora, sinCatalogar, tiempoMedioADecision } from "./casos/metricas";
import { leerEvaluacion, resultados, type Par } from "./evaluacion/calculo";
import { marcas } from "./evaluacion/Grafico";
import { dentroDeCaja, dentroDeCirculo, distribuir, puntoBezier } from "./mapa/distribucion";
import { deHoy } from "./mapa/PanelEnVivo";
import { equiposDe, esExterna, externasDe } from "./mapa/modeloMapa";

const sinEspera = () => Promise.resolve();

async function demo(ruta: string, modoDemo = true) {
  window.history.pushState({}, "", ruta);
  const cliente = new ClienteDemo(sinEspera);
  render(<App modoDemo={modoDemo} crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  if (!modoDemo) await u.type(screen.getByLabelText("Clave de API"), "x");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  return { u, cliente };
}

const kpi = (nombre: string) => within(screen.getByRole("region", { name: "Contadores de casos" }))
  .getByText(nombre, { selector: "dt" }).parentElement!.textContent;

// ---------- Casos ----------
test("Casos (demo): cinco KPIs, gráficos, resumen e IP desde los expedientes", async () => {
  await demo("/casos");
  await screen.findByRole("table");
  await waitFor(() => expect(kpi("Sin catalogar")).toContain("activo fuera del catálogo"));
  expect(kpi("Pendientes de decisión")).toContain("5");
  expect(kpi("Alta pendientes")).toContain("1");
  expect(kpi("Con decisión")).toContain("3");
  expect(kpi("Tiempo a decisión")).toContain("10 min");
  expect(kpi("Sin catalogar")).toContain("1");
  expect(screen.getByRole("img", { name: /casos, .* en Alta/ })).toBeInTheDocument();
  expect(screen.getByText("Casos por equipo")).toBeInTheDocument();
  const fila = screen.getByRole("link", { name: "C-0001" }).closest("tr")!;
  expect(fila).toHaveTextContent("brute force");
  expect(fila).toHaveTextContent("203.0.113.10");
});

test("Casos: filtros por equipo y periodo; el panel muestra y decide el caso elegido", async () => {
  const { u } = await demo("/casos");
  await screen.findByRole("table");
  await u.selectOptions(screen.getByLabelText("Equipo"), "srv-bd");
  const filas = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
  expect(filas().every((f) => f.textContent!.includes("srv-bd"))).toBe(true);
  await u.selectOptions(screen.getByLabelText("Periodo"), "1h");
  expect(screen.getByText("Ningún caso coincide con los filtros.")).toBeInTheDocument();
  await u.selectOptions(screen.getByLabelText("Periodo"), "todo");
  await u.selectOptions(screen.getByLabelText("Equipo"), "");
  await u.click(screen.getByRole("button", { name: "Ver en el panel el caso C-0001" }));
  const panel = screen.getByRole("complementary", { name: "Caso seleccionado" });
  await within(panel).findByLabelText("Justificación (obligatoria)");
  expect(panel).toHaveTextContent("Motivos de la sugerencia");
  for (const r of within(panel).getAllByRole("radio")) expect(r).not.toBeChecked();
  await u.click(within(panel).getByRole("radio", { name: "Escalar" }));
  await u.selectOptions(within(panel).getByLabelText("Prioridad considerada por ti"), "Alta");
  await u.type(within(panel).getByLabelText("Justificación (obligatoria)"),
    "Intentos repetidos desde una IP externa.");
  await u.click(within(panel).getByRole("button", { name: "Revisar y registrar" }));
  await u.click(within(panel).getByRole("button", { name: "Confirmar y registrar" }));
  await waitFor(() => expect(screen.getByRole("link", { name: "C-0001" }).closest("tr"))
    .toHaveTextContent("Decidido: Escalar"));
});

test("Casos (API simulada): sin IP de origen se muestra «—» y no se inventa", async () => {
  const caso = leerJson<ExpedienteSalida>("contrato-actual/expediente.json");
  const lista = leerJson<ListaCasos>("contrato-actual/lista.json");
  const sinIp = { ...caso, alerta: { ...caso.alerta, ip_origen: null } };
  const rutas = Object.fromEntries(lista.casos.map((c) =>
    [`GET /casos/${c.id}`, { cuerpo: { ...sinIp, id: c.id } }]));
  const { cliente } = clienteSimulado({ "GET /casos": { cuerpo: lista }, ...rutas });
  await entrar(cliente);
  const fila = (await screen.findByRole("link", { name: "C-0001" })).closest("tr")!;
  await waitFor(() => expect(fila).toHaveTextContent(caso.alerta.regla_descripcion!));
  expect(fila.querySelector('[data-etiqueta="IP origen"]')).toHaveTextContent("—");
});

test("cifras de Casos: solo con lo cargado", () => {
  const c = (id: string, t0: string, t1: string | null, extra = {}) =>
    ({ id, t0, t1, prioridad_sugerida: "Alta", agente_nombre: "a", ...extra }) as never;
  const lista = [c("1", "2026-12-01T10:00:00Z", "2026-12-01T10:04:00Z"),
    c("2", "2026-12-01T10:30:00Z", "2026-12-01T10:38:00Z", { prioridad_sugerida: "Baja" }),
    c("3", "2026-12-01T11:00:00Z", null, { agente_nombre: "b" })];
  expect(tiempoMedioADecision(lista)).toEqual({ minutos: 6, casos: 2 });
  expect(tiempoMedioADecision([lista[2]!])).toBeNull();
  expect([duracion(0.4), duracion(6), duracion(90), duracion(5000)])
    .toEqual(["< 1 min", "6 min", "1.5 h", "3.5 d"]);
  expect(porHora(lista)).toEqual([{ clave: "2026-12-01T10", total: 2, alta: 1 },
    { clave: "2026-12-01T11", total: 1, alta: 1 }]);
  expect(porEquipo(lista)).toEqual([{ equipo: "a", total: 2 }, { equipo: "b", total: 1 }]);
  expect(sinCatalogar(lista, new Map())).toEqual({ total: 0, pendientes: 3 });
});

// ---------- Detalle ----------
test("Detalle: línea de tiempo, indicadores y exportar el caso como JSON", async () => {
  const guardado: { blob?: Blob; nombre?: string } = {};
  URL.createObjectURL = vi.fn((b: Blob) => {
    guardado.blob = b;
    return "blob:x";
  }) as never;
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    guardado.nombre = this.download;
  });
  const { u, cliente } = await demo("/casos");
  await u.click(await screen.findByRole("link", { name: "C-0002" }));
  const linea = (await screen.findByRole("heading", { name: "Línea de tiempo" })).closest("section")!;
  expect(linea).toHaveTextContent("SARA investiga (t0)");
  expect(linea).toHaveTextContent("Decisión: Escalar (t1)");
  expect(screen.getByRole("heading", { name: "Indicadores" }).closest("section"))
    .toHaveTextContent("198.51.100.21");
  expect(document.querySelector(".expediente__celda--caso")).toBeInTheDocument();
  await u.click(screen.getByRole("button", { name: "Exportar JSON" }));
  expect(guardado.nombre).toBe("sara_DEMO-FICTICIO_caso_C-0002.json");
  expect(JSON.parse(await guardado.blob!.text())).toEqual(await cliente.obtenerCaso("demo-0002"));
  vi.restoreAllMocks();
});

// ---------- En vivo ----------
test("En vivo (demo): un círculo por equipo, arcos solo de IP externas y últimos casos", async () => {
  await demo("/en-vivo");
  const mapa = await screen.findByRole("img", { name: /Mapa de equipos\. .*srv-bd/ });
  await waitFor(() => expect(document.querySelectorAll(".mapa__arco").length).toBeGreaterThan(0));
  const equipos = [...mapa.querySelectorAll("[data-equipo]")];
  expect(equipos.map((g) => g.getAttribute("data-equipo")))
    .toEqual(["pc-analista", "pc-lab-01", "pc-nuevo", "srv-bd", "srv-web"]);
  expect(mapa.querySelector('[data-equipo="srv-web"]')).toHaveAttribute("data-prioridad", "Alta");
  const ips = [...mapa.querySelectorAll(".mapa__ip")].map((t) => t.textContent);
  expect([...ips].sort()).toEqual(["198.51.100.21", "203.0.113.10"]); // las 10.10.0.x no son externas
  expect(mapa).toHaveTextContent(/IP externa · \d+ alertas?/);
  await waitFor(() => expect(mapa).toHaveTextContent("Importancia"));
  expect(screen.getByRole("list", { name: "De la alerta a la decisión" }))
    .toHaveTextContent(/8 alertas investigadas.*SARA investiga.*5 diligencias.*Alta.*Analista decide.*3 con decisión.*5 pendientes/);
  const panel = screen.getByRole("complementary", { name: "Hace un momento" });
  expect(panel).toHaveTextContent("Pendientes5");
  expect(within(panel).getByRole("link", { name: "Ver los 8 casos →" })).toHaveAttribute("href", "/casos");
  expect(screen.getByText(/se actualiza cada 3 segundos/)).toBeInTheDocument();
  expect(within(screen.getByRole("region", { name: "Últimos casos" }))
    .getAllByRole("link")).toHaveLength(6);
});

test("En vivo (API simulada): sin IP de origen no hay arcos ni error", async () => {
  const lista = leerJson<ListaCasos>("contrato-actual/lista.json");
  const caso = leerJson<ExpedienteSalida>("contrato-actual/expediente.json");
  const rutas = Object.fromEntries(lista.casos.map((c) => [`GET /casos/${c.id}`,
    { cuerpo: { ...caso, id: c.id, alerta: { ...caso.alerta, ip_origen: null } } }]));
  const { cliente, pedidas } = clienteSimulado({ "GET /casos": { cuerpo: lista }, ...rutas });
  await entrar(cliente, "/en-vivo");
  await screen.findByRole("img", { name: /Mapa de equipos/ });
  await waitFor(() => expect(pedidas.filter((p) => p.startsWith("GET /casos/")).length).toBe(2));
  expect(document.querySelectorAll(".mapa__arco")).toHaveLength(0);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByText(/No se pudo/)).not.toBeInTheDocument();
});

test("En vivo: vuelve a consultar cada 3 s mientras está abierta", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  try {
    const lista = leerJson<ListaCasos>("contrato-actual/lista.json");
    const { cliente, pedidas } = clienteSimulado({ "GET /casos": { cuerpo: lista } });
    await entrar(cliente, "/en-vivo");
    await screen.findByRole("img", { name: /Mapa de equipos/ });
    const cuenta = () => pedidas.filter((p) => p === "GET /casos").length;
    const antes = cuenta();
    await vi.advanceTimersByTimeAsync(9_500);
    expect(cuenta()).toBeGreaterThanOrEqual(antes + 3);
  } finally {
    vi.useRealTimers();
  }
});

test("mapa: IP externas y prioridad máxima", () => {
  expect(["203.0.113.10", "8.8.8.8", "172.32.0.1"].every(esExterna)).toBe(true);
  expect(["10.10.0.14", "192.168.1.4", "172.16.0.1", "127.0.0.1", "no-es-ip"].some(esExterna)).toBe(false);
  const c = (p: string | null) => ({ agente_nombre: "x", agente_id: "1", prioridad_sugerida: p }) as never;
  expect(equiposDe([c("Baja"), c(null), c("Media")])[0]).toMatchObject({ casos: 3, maxima: "Media" });
  expect(equiposDe([c("Información insuficiente")])[0]!.maxima).toBe("Información insuficiente");
});

test("mapa: como mucho 4 orígenes, el resto se cuenta, y ningún arco pisa nada", () => {
  const equipos = ["pc-analista", "pc-lab-01", "pc-nuevo", "srv-bd", "srv-web"]
    .map((nombre, i) => ({ nombre, agente: null, casos: 3 + i * 9, maxima: "Alta" }));
  const externas = ["198.51.100.21", "203.0.113.10", "203.0.113.77", "192.0.2.8", "192.0.2.9", "192.0.2.10"]
    .map((ip, i) => ({ ip, equipos: [equipos[i % 5]!.nombre], alertas: 9 - i, alta: i === 0 }));
  for (const [ancho, alto, rem] of [[1100, 640, 16], [1500, 1008, 18], [820, 520, 14], [960, 650, 14.4]] as const) {
    const d = distribuir(equipos, externas, ancho, alto, rem);
    expect(d.marcadores).toHaveLength(4);
    expect(d.restantes).toBe(2);
    const arcos = d.marcadores.flatMap((m) => m.arcos);
    expect(arcos.length, `arcos a ${ancho}`).toBeGreaterThanOrEqual(3);
    for (const arco of arcos) {
      for (let i = 1; i < 200; i++) {
        const p = puntoBezier(arco.inicio, arco.control, arco.fin, i / 200);
        for (const n of d.nodos) {
          expect(dentroDeCirculo(p, n, -1.5), `círculo ${n.equipo.nombre} a ${ancho}`).toBe(false);
          expect(dentroDeCaja(p, n.rotulo), `rótulo ${n.equipo.nombre} a ${ancho}`).toBe(false);
        }
        for (const m of d.marcadores) expect(dentroDeCaja(p, m.rotulo), m.externa.ip).toBe(false);
      }
    }
    // Los marcadores viven en las columnas de los lados, nunca sobre un equipo.
    for (const m of d.marcadores) {
      for (const n of d.nodos) {
        const solapa = m.rotulo.x0 < n.x + n.r && m.rotulo.x1 > n.x - n.r
          && m.rotulo.y0 < n.y + n.r && m.rotulo.y1 > n.y - n.r;
        expect(solapa, `${m.externa.ip} sobre ${n.equipo.nombre} a ${ancho}`).toBe(false);
      }
    }
  }
  // Sin sitio para columnas (teléfono): las IP van en una lista, sin arcos.
  const movil = distribuir(equipos, externas, 366, 430, 14);
  expect(movil.marcadores).toHaveLength(0);
  expect(movil.enLista).toHaveLength(4);
  for (const n of movil.nodos) expect(n.x - n.r).toBeGreaterThanOrEqual(0);
});

test("mapa: sin IP no hay orígenes", () => {
  const c = { id: "1", agente_nombre: "a", prioridad_sugerida: "Alta", t0: "2026-12-01T00:10:00Z" } as never;
  expect(externasDe([c], new Map())).toEqual([]);
});

// «Hoy» cuenta en hora LOCAL del navegador. Las horas se arman con componentes locales para
// que la prueba dé lo mismo en cualquier zona horaria del equipo que la ejecuta.
const local = (a: number, m: number, d: number, h: number, min = 0, s = 0) =>
  new Date(a, m - 1, d, h, min, s);
const caso = (t0: string) => ({ id: t0, t0 }) as never;

test("«Hoy» cuenta los casos del día local, no del día UTC", () => {
  const ahora = local(2026, 12, 1, 23, 0).getTime();
  const casos = [
    caso(local(2026, 12, 1, 0, 10).toISOString()),   // hoy, justo después de medianoche local
    caso(local(2026, 12, 1, 23, 59, 59).toISOString()), // hoy, al final del día local
    caso(local(2026, 11, 30, 23, 59, 59).toISOString()), // ayer, un segundo antes
    caso(local(2026, 12, 2, 0, 0, 0).toISOString()),     // mañana, a medianoche local
  ];
  expect(deHoy(casos, ahora)).toBe(2);
  expect(deHoy(casos, local(2026, 12, 2, 0, 0, 1).getTime())).toBe(1);
  expect(deHoy(casos, local(2026, 12, 3, 12).getTime())).toBe(0);
});

test("«Hoy» ignora un t0 ilegible y cuenta por separado cada mes y año", () => {
  const ahora = local(2026, 12, 1, 12).getTime();
  expect(deHoy([caso("no es una hora"), caso("")], ahora)).toBe(0);
  expect(deHoy([caso(local(2025, 12, 1, 12).toISOString()),
    caso(local(2026, 1, 1, 12).toISOString())], ahora)).toBe(0);
});

test("el panel de En vivo rotula la cifra «Hoy», sin «(UTC)»", () => {
  const fuente = readFileSync(join(__dirname, "mapa", "PanelEnVivo.tsx"), "utf-8");
  expect(fuente).toContain("<dt title=\"Casos investigados hoy, en la hora local del navegador\">Hoy</dt>");
  expect(fuente).not.toContain("Hoy (UTC)");
});

// ---------- Cómo funciona ----------
test("Cómo funciona: diligencias, papeles, arquitectura, límites y 4 prioridades", async () => {
  await demo("/como-funciona", false);
  await screen.findByRole("heading", { level: 1, name: "De la alerta a la decisión" });
  for (const titulo of ["Las 5 diligencias, todas de solo lectura", "Cómo se reparten los papeles",
    "Arquitectura", "Lo que SARA no hace", "Las cuatro prioridades"]) {
    expect(screen.getByRole("heading", { level: 2, name: titulo })).toBeInTheDocument();
  }
  expect(document.querySelectorAll(".como-vista__diligencias li")).toHaveLength(5);
  expect(document.querySelectorAll(".como-vista__prioridades > div")).toHaveLength(4);
  expect(screen.getByText(/No bloquea, no aísla/)).toBeInTheDocument();
  expect(screen.getByText(/Arquitectura hexagonal/)).toBeInTheDocument();
  expect([...document.querySelectorAll(".como-vista__numero")].map((n) => n.textContent!.slice(0, 2)))
    .toEqual(["01", "02", "03", "04", "05"]);
});

// ---------- Evaluación ----------
test("eje del gráfico: pasos redondos hasta cubrir el mayor tiempo", () => {
  expect(marcas(41)).toEqual([0, 10, 20, 30, 40, 50]);
  expect(marcas(38)).toEqual([0, 10, 20, 30, 40]);
  expect(marcas(7)).toEqual([0, 2, 4, 6, 8]);
  expect(marcas(130).at(-1)).toBeGreaterThanOrEqual(130);
  expect(marcas(130).length).toBeLessThanOrEqual(8);
});

const pares = (cambio: (p: Par, i: number) => unknown = (p) => p) =>
  JSON.stringify({ pares: EVALUACION_EJEMPLO.map(cambio) });
const archivo = (texto: string) => new File([texto], "eval.json", { type: "application/json" });

test.each([
  ["no es JSON", "{", /no es un JSON válido/],
  ["sin lista", '{"otra": 1}', /Se esperaba una lista/],
  ["11 pares", JSON.stringify(EVALUACION_EJEMPLO.slice(1)), /Debe haber 12 pares y hay 11/],
  ["tiempo negativo", pares((p, i) => (i ? p : { ...p, tiempo_sara_min: -1 })), /tiempo_sara_min/],
  ["tiempo como texto", pares((p, i) => (i ? p : { ...p, tiempo_manual_min: "5" })), /tiempo_manual_min/],
  ["prioridad inventada", pares((p, i) => (i ? p : { ...p, prioridad_experto: "Urgente" })), /prioridad_experto/],
  ["caso repetido", pares((p) => ({ ...p, caso: "X" })), /repetido/],
  ["falta el caso", pares((p, i) => (i ? p : { ...p, caso: " " })), /falta «caso»/],
])("Evaluación rechaza: %s", (_n, texto, motivo) => {
  const r = leerEvaluacion(texto);
  expect("errores" in r && r.errores.join(" ")).toMatch(motivo);
});

test("Evaluación calcula medias, reducción y coincidencias", () => {
  const base = (m: number, s: number, igual: boolean, i: number): Par => ({
    caso: `c${i}`, tiempo_manual_min: m, tiempo_sara_min: s,
    prioridad_sara: "Alta", prioridad_experto: igual ? "Alta" : "Media" });
  const lista = Array.from({ length: 12 }, (_, i) => base(i < 6 ? 10 : 20, i < 6 ? 6 : 12, i < 9, i));
  expect(resultados(lista)).toEqual({ mediaManual: 15, mediaSara: 9, reduccion: 40, coincidencias: 9, total: 12 });
  expect(resultados([base(5, 10, true, 0)]).reduccion).toBe(-100);
  expect("pares" in leerEvaluacion(String.fromCharCode(0xfeff) + JSON.stringify(lista))).toBe(true);
});

test("Evaluación sin archivo (modo real): selector y nota, ninguna cifra", async () => {
  const { u } = await demo("/evaluacion", false);
  await screen.findByRole("heading", { level: 1, name: "Evaluación" });
  const principal = screen.getByRole("main");
  expect(principal).toHaveTextContent("Sin archivo cargado no se muestra ninguna cifra.");
  expect(principal.querySelector("dl, table, svg, figure")).toBeNull();
  const panel = screen.getByRole("complementary", { name: "Resultados y método" });
  expect(panel).toHaveTextContent("[PENDIENTE autor]");
  expect(within(panel).queryByRole("region", { name: /Resultados/ })).toBeNull();
  expect(panel).not.toHaveTextContent(/\d+ min|%/);
  expect(screen.getByText("Ningún archivo cargado")).toBeInTheDocument();
  // El selector es propio y en español; el control nativo queda oculto.
  const selector = screen.getByLabelText("Cargar archivo JSON de la evaluación");
  expect(selector).toHaveClass("visualmente-oculto");
  expect(selector.closest("label")).toHaveClass("boton");
  expect(screen.getByRole("button", { name: "Exportar CSV" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Exportar JSON" })).toBeInTheDocument();
  expect(principal).not.toHaveTextContent(/Media manual|Reducción|Valores de ejemplo/);

  await u.upload(screen.getByLabelText("Cargar archivo JSON de la evaluación"), archivo("{mal"));
  expect(await screen.findByRole("alert")).toHaveTextContent("No se cargó el archivo");
  expect(principal.querySelector("dl, table, figure")).toBeNull();

  await u.upload(screen.getByLabelText("Cargar archivo JSON de la evaluación"), archivo(pares()));
  expect(await screen.findByText("Coincidencias de prioridad")).toBeInTheDocument();
  const r = resultados(EVALUACION_EJEMPLO);
  expect(screen.getByText("eval.json")).toBeInTheDocument();
  expect(screen.getByText("Coincidencias de prioridad").parentElement)
    .toHaveTextContent(`${r.coincidencias} de 12`);
  expect(document.querySelectorAll("[data-par]")).toHaveLength(12);
  // Sigue en memoria al cambiar de vista.
  await u.click(screen.getByRole("link", { name: "Cómo funciona" }));
  await u.click(screen.getByRole("link", { name: "Evaluación" }));
  expect(screen.getByText("eval.json")).toBeInTheDocument();
  expect(Object.keys(window.localStorage).join()).not.toMatch(/eval/i);
  await u.click(screen.getByRole("button", { name: "Quitar el archivo" }));
  expect(screen.getByRole("main").querySelector("table")).toBeNull();
});

test("Evaluación en demo: valores de ejemplo avisados de forma visible", async () => {
  await demo("/evaluacion");
  expect((await screen.findAllByText(/Valores de ejemplo/i)).length).toBeGreaterThan(0);
  expect(screen.getByRole("region", { name: "Resultados con valores de ejemplo" })).toBeInTheDocument();
  expect(screen.getByText(/VALORES DE EJEMPLO/)).toBeInTheDocument(); // también en el gráfico
});
