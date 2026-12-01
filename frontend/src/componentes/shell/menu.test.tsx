/** Menú: alternar y recordar, anchuras (matchMedia simulado), cajón, panel y foco. */
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { ClienteDemo } from "../../demo/clienteDemo";
import { CLAVE_MENU } from "./preferenciaMenu";

let ancho = 1440;
const escuchas = new Set<() => void>();

function simularAnchura(px: number) {
  ancho = px;
  window.matchMedia = ((consulta: string) => {
    const max = /max-width:\s*(\d+)px/.exec(consulta)?.[1];
    const min = /min-width:\s*(\d+)px/.exec(consulta)?.[1];
    return {
      get matches() {
        return max ? ancho <= Number(max) : ancho >= Number(min);
      },
      media: consulta,
      addEventListener: (_: string, f: () => void) => escuchas.add(f),
      removeEventListener: (_: string, f: () => void) => escuchas.delete(f),
    } as unknown as MediaQueryList;
  }) as typeof window.matchMedia;
}

const redimensionar = (px: number) => act(() => {
  ancho = px;
  escuchas.forEach((f) => f());
});

const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
  escuchas.clear();
  vi.restoreAllMocks();
});

async function entrar(px: number) {
  simularAnchura(px);
  window.history.pushState({}, "", "/casos");
  const salida = render(<App modoDemo crearCliente={() => new ClienteDemo(() => Promise.resolve())} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("table");
  return { u, ...salida };
}

const shell = () => document.querySelector(".shell")!;
const boton = (nombre: string) => screen.getByRole("button", { name: nombre });
const nav = () => screen.getByRole("navigation", { name: "Secciones" });

test("el menú es solo texto: cinco entradas, sin Exportación y sin iconos", async () => {
  await entrar(1440);
  const enlaces = within(nav()).getAllByRole("link");
  expect(enlaces.map((a) => a.textContent))
    .toEqual(["Casos", "Detalle del caso", "En vivo", "Cómo funciona", "Evaluación"]);
  expect(nav().querySelector("svg")).toBeNull();
  expect(enlaces[0]).toHaveAttribute("aria-current", "page");
  // El único símbolo es el del botón que oculta el menú.
  const menu = document.getElementById("menu-principal")!;
  expect(menu.querySelectorAll("svg")).toHaveLength(1);
  expect(menu).toHaveTextContent("Wazuh · solo lectura");
  expect(menu).toHaveTextContent("Sesión: analista-01");
  await waitFor(() => expect(menu).toHaveTextContent(/Actualizado hace \d+ s/));
  expect(menu).toHaveTextContent("Datos ficticios de demostración");
  expect(document.querySelector(".herramientas-demo")).toBeNull();
});

test("«Detalle del caso» abre un caso y queda marcado; después recuerda el último", async () => {
  const { u } = await entrar(1440);
  await u.click(within(nav()).getByRole("link", { name: "Detalle del caso" }));
  expect(await screen.findByRole("article", { name: "Expediente C-0001" })).toBeInTheDocument();
  expect(within(nav()).getByRole("link", { name: "Detalle del caso" })).toHaveAttribute("aria-current", "page");
  await u.click(within(nav()).getByRole("link", { name: "Casos" }));
  await u.click(await screen.findByRole("link", { name: "C-0004" }));
  await screen.findByRole("article", { name: "Expediente C-0004" });
  await u.click(within(nav()).getByRole("link", { name: "En vivo" }));
  await u.click(within(nav()).getByRole("link", { name: "Detalle del caso" }));
  expect(await screen.findByRole("article", { name: "Expediente C-0004" })).toBeInTheDocument();
});

test("desde 1280 se contrae del todo, lo dice y lo recuerda", async () => {
  const { u, unmount } = await entrar(1440);
  const contraer = boton("Contraer el menú");
  expect(contraer).toHaveAttribute("aria-expanded", "true");
  expect(contraer).toHaveAttribute("aria-controls", "menu-principal");
  await u.click(contraer);
  expect(screen.queryByRole("navigation", { name: "Secciones" })).not.toBeInTheDocument();
  expect(shell()).not.toHaveClass("shell--menu");
  expect(boton("Expandir el menú")).toHaveAttribute("aria-expanded", "false");
  expect(window.localStorage.getItem(CLAVE_MENU)).toBe("contraido");
  unmount();
  window.history.pushState({}, "", "/casos");
  const segunda = await entrar(1440);
  expect(screen.queryByRole("navigation", { name: "Secciones" })).not.toBeInTheDocument();
  await segunda.u.click(boton("Expandir el menú"));
  expect(nav()).toBeInTheDocument();
  expect(window.localStorage.getItem(CLAVE_MENU)).toBe("expandido");
});

test("con el almacenamiento bloqueado el menú funciona igual", async () => {
  const bloqueado = () => {
    throw new DOMException("bloqueado", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(bloqueado);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(bloqueado);
  const { u } = await entrar(1440);
  await u.click(boton("Contraer el menú"));
  await u.click(boton("Expandir el menú"));
  expect(shell()).toHaveClass("shell--menu");
});

test("por debajo de 1280 el menú está oculto, aunque se hubiera dejado desplegado", async () => {
  window.localStorage.setItem(CLAVE_MENU, "expandido");
  await entrar(1024);
  expect(screen.queryByRole("navigation", { name: "Secciones" })).not.toBeInTheDocument();
  expect(boton("Abrir el menú")).toHaveAttribute("aria-expanded", "false");
  redimensionar(1440);
  expect(nav()).toBeInTheDocument();
});

test.each([390, 1024])("a %i px: cajón con foco dentro; Esc cierra y devuelve el foco", async (px) => {
  const { u } = await entrar(px);
  expect(screen.queryByRole("navigation", { name: "Secciones" })).not.toBeInTheDocument();
  const hamburguesa = boton("Abrir el menú");
  expect(hamburguesa).toHaveAttribute("aria-expanded", "false");
  await u.click(hamburguesa);
  const cajon = screen.getByRole("dialog", { name: "Menú" });
  expect(hamburguesa).toHaveAttribute("aria-expanded", "true");
  expect(cajon).toContainElement(document.activeElement as HTMLElement);
  expect(document.querySelector(".shell__principal")).toHaveAttribute("inert");
  for (let i = 0; i < 10; i++) await u.tab();       // el foco no se sale
  expect(cajon).toContainElement(document.activeElement as HTMLElement);
  await u.keyboard("{Escape}");
  expect(screen.queryByRole("dialog", { name: "Menú" })).not.toBeInTheDocument();
  expect(hamburguesa).toHaveFocus();
});

test("móvil: se cierra al tocar fuera y al elegir una sección", async () => {
  const { u } = await entrar(390);
  await u.click(boton("Abrir el menú"));
  await u.click(screen.getByTestId("velo"));
  expect(screen.queryByRole("dialog", { name: "Menú" })).not.toBeInTheDocument();
  await u.click(boton("Abrir el menú"));
  await u.click(within(nav()).getByRole("link", { name: "Cómo funciona" }));
  expect(await screen.findByRole("heading", { level: 1, name: "De la alerta a la decisión" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Menú" })).not.toBeInTheDocument();
});

test.each([[1280, "panel--media"], [1024, "panel--media"], [390, "panel--movil"]])(
  "a %i px el panel del caso se superpone; Esc lo cierra y devuelve el foco", async (px, clase) => {
    const { u } = await entrar(px);
    expect(screen.queryByRole("dialog", { name: "Caso seleccionado" })).not.toBeInTheDocument();
    const ver = boton("Ver en el panel el caso C-0001");
    await u.click(ver);
    const panel = screen.getByRole("dialog", { name: "Caso seleccionado" });
    expect(panel).toHaveClass(clase);
    expect(panel).toContainElement(document.activeElement as HTMLElement);
    expect(await within(panel).findByLabelText("Justificación (obligatoria)")).toBeInTheDocument();
    await u.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: "Caso seleccionado" })).not.toBeInTheDocument();
    expect(ver).toHaveFocus();
    await u.click(ver);
    await u.click(screen.getByTestId("velo-panel"));
    expect(screen.queryByRole("dialog", { name: "Caso seleccionado" })).not.toBeInTheDocument();
  });

test("desde 1360 el panel es fijo y J / K recorren los casos sin escribir en campos", async () => {
  const { u } = await entrar(1440);
  const panel = screen.getByRole("complementary", { name: "Caso seleccionado" });
  expect(panel).toHaveClass("panel--fijo");
  expect(panel).toHaveTextContent("Elige un caso de la lista");
  const elegida = () => document.querySelector('tr[aria-selected="true"] .lista__numero')?.textContent;
  await u.keyboard("j");
  const primera = elegida();
  expect(primera).toBeTruthy();
  await u.keyboard("j");
  expect(elegida()).not.toBe(primera);
  await u.keyboard("k");
  expect(elegida()).toBe(primera);
  await u.type(screen.getByLabelText("Buscar por número de caso o agente"), "j");
  expect(elegida()).toBeUndefined(); // se filtró la lista; no se movió la selección
});

test("al imprimir se ocultan menú y paneles", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const leer = (r: string) => readFileSync(join(__dirname, r), "utf-8");
  expect(leer("shell.css")).toMatch(/@media print[\s\S]*\.menu, \.topbar, \.shell__velo \{ display: none !important; \}/);
  expect(leer("panel.css")).toMatch(/@media print \{ \.panel, \.panel__velo/);
});

test("escala fluida: el tamaño raíz usa clamp y las hojas van en rem", async () => {
  const { readFileSync } = await import("node:fs");
  const { join } = await import("node:path");
  const leer = (r: string) => readFileSync(join(__dirname, "..", "..", r), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
  expect(leer("estilos/base.css")).toContain("html { font-size: clamp(14px, 0.4vw + 8.3px, 18px); }");
  for (const hoja of ["componentes/shell/shell.css", "componentes/shell/panel.css", "pantallas/mapa/mapa.css",
    "pantallas/como/como.css", "pantallas/evaluacion/evaluacion.css", "pantallas/exportacion/exportacion.css"]) {
    // Fuera de @media/@container y de «max(…, 44px)», en pantalla solo hay bordes en px.
    const sueltos = leer(hoja).replace(/@(media|container)[^{]*\{/g, "").replace(/max\([^)]*\)/g, "").replace(/(?:border|outline)[\w-]*:[^;}]*/g, "")
      .match(/(?<![\w.])(?:[2-9]|\d{2,})px/g);
    expect(sueltos, hoja).toBeNull();
  }
});
