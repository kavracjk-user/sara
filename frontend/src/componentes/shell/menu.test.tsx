/** Menú: alternar y recordar, anchuras (matchMedia simulado), cajón, panel y foco. */
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { ClienteDemo } from "../../demo/clienteDemo";
import { CLAVE_MENU } from "./preferenciaMenu";

let ancho = 1440;
const escuchas = new Set<() => void>();

function simularAnchura(px: number) {
  ancho = px;
  window.matchMedia = ((consulta: string) => {
    const max = Number(/max-width:\s*(\d+)px/.exec(consulta)?.[1] ?? 0);
    return {
      get matches() {
        return ancho <= max;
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

test("en grande empieza desplegado; el botón lo contrae, lo dice y lo recuerda", async () => {
  const { u, unmount } = await entrar(1440);
  const contraer = boton("Contraer el menú");
  expect(contraer).toHaveAttribute("aria-expanded", "true");
  expect(contraer).toHaveAttribute("aria-controls", "menu-principal");
  expect(document.getElementById("menu-principal")).toContainElement(nav());
  expect(shell()).not.toHaveClass("shell--rail");
  await u.click(contraer);
  expect(boton("Expandir el menú")).toHaveAttribute("aria-expanded", "false");
  expect(shell()).toHaveClass("shell--rail");
  expect(window.localStorage.getItem(CLAVE_MENU)).toBe("contraido");
  // En el rail el nombre sigue disponible: texto oculto y sugerencia al pasar.
  const enlace = within(nav()).getByRole("link", { name: "En vivo" });
  expect(enlace).toHaveAttribute("title", "En vivo");
  expect(enlace.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  unmount();
  await entrar(1440);                               // se restaura
  expect(shell()).toHaveClass("shell--rail");
});

test("con el almacenamiento bloqueado el menú funciona igual", async () => {
  const bloqueado = () => {
    throw new DOMException("bloqueado", "SecurityError");
  };
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(bloqueado);
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(bloqueado);
  const { u } = await entrar(1440);
  await u.click(boton("Contraer el menú"));
  expect(shell()).toHaveClass("shell--rail");
  await u.click(boton("Expandir el menú"));
  expect(shell()).not.toHaveClass("shell--rail");
});

test("en anchura mediana empieza como rail; la elección del analista manda", async () => {
  const { u } = await entrar(1024);
  expect(shell()).toHaveClass("shell--rail");
  await u.click(boton("Expandir el menú"));
  expect(shell()).not.toHaveClass("shell--rail");
  redimensionar(1440);
  redimensionar(1024);
  expect(shell()).not.toHaveClass("shell--rail");
});

test("sin elección, el menú sigue a la anchura", async () => {
  await entrar(1440);
  redimensionar(1024);
  expect(shell()).toHaveClass("shell--rail");
  redimensionar(1440);
  expect(shell()).not.toHaveClass("shell--rail");
});

test("móvil: cajón con foco dentro; Esc cierra y devuelve el foco", async () => {
  const { u } = await entrar(390);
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
  expect(await screen.findByRole("heading", { level: 1, name: "Cómo funciona" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog", { name: "Menú" })).not.toBeInTheDocument();
});

test.each([[1024, "panel--media"], [390, "panel--movil"]])(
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

test("en grande el panel es fijo y J / K recorren los casos sin escribir en campos", async () => {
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
  expect(leer("../../pantallas/casos/casos.css")).toMatch(/@media print \{ \.panel, \.panel__velo/);
});
