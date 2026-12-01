/** Tema: preferencia guardada con try/catch, «Sistema» por defecto, selector del menú. */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { App } from "../App";
import { ClienteDemo } from "../demo/clienteDemo";
import { CLAVE_TEMA, fijarTema, leerTema, resolverTema } from "./tema";

const original = window.matchMedia;
afterEach(() => {
  window.matchMedia = original;
  delete document.documentElement.dataset.tema;
  vi.restoreAllMocks();
  vi.resetModules();
});

/**
 * matchMedia simulado: la consulta de color sigue a `claro` y las de anchura dan una
 * pantalla de 1440 px (menú desplegado). `cambiar` simula un cambio del sistema.
 */
function sistemaConColor(claro: boolean) {
  let escucha: (() => void) | null = null;
  const estado = { claro };
  window.matchMedia = ((consulta: string) => ({
    get matches() {
      if (/prefers-color-scheme/.test(consulta)) return /light/.test(consulta) && estado.claro;
      const max = /max-width:\s*(\d+)px/.exec(consulta)?.[1];
      const min = /min-width:\s*(\d+)px/.exec(consulta)?.[1];
      if (max) return 1440 <= Number(max);
      if (min) return 1440 >= Number(min);
      return false;
    },
    media: consulta,
    addEventListener: (_: string, f: () => void) => { escucha = f; },
    removeEventListener: () => { escucha = null; },
  }) as unknown as MediaQueryList) as typeof window.matchMedia;
  return { cambiar(v: boolean) { estado.claro = v; escucha?.(); } };
}

test("por defecto es «Sistema»; un valor raro o ausente también", () => {
  expect(leerTema()).toBe("sistema");
  localStorage.setItem(CLAVE_TEMA, "morado");
  expect(leerTema()).toBe("sistema");
  for (const v of ["oscuro", "claro", "sistema"] as const) {
    localStorage.setItem(CLAVE_TEMA, v);
    expect(leerTema()).toBe(v);
  }
});

test("con el almacenamiento bloqueado no falla y sigue funcionando", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
  expect(leerTema()).toBe("sistema");
  expect(() => fijarTema("claro")).not.toThrow();
  expect(document.documentElement.dataset.tema).toBe("claro");
});

test("resolverTema: «Sistema» sigue al sistema; las otras dos, no", () => {
  expect(resolverTema("sistema", true)).toBe("claro");
  expect(resolverTema("sistema", false)).toBe("oscuro");
  expect(resolverTema("claro", false)).toBe("claro");
  expect(resolverTema("oscuro", true)).toBe("oscuro");
});

test("iniciarTema aplica el guardado y «Sistema» sigue los cambios del sistema", async () => {
  const sistema = sistemaConColor(true);
  const m = await import("./tema");
  m.iniciarTema();
  expect(document.documentElement.dataset.tema).toBe("claro");
  sistema.cambiar(false);
  expect(document.documentElement.dataset.tema).toBe("oscuro");
  m.fijarTema("claro"); // una elección fija deja de seguir al sistema
  sistema.cambiar(false);
  expect(document.documentElement.dataset.tema).toBe("claro");
  expect(localStorage.getItem(CLAVE_TEMA)).toBe("claro");
});

test("sin matchMedia, «Sistema» queda en oscuro", async () => {
  // @ts-expect-error: un navegador sin matchMedia
  window.matchMedia = undefined;
  const m = await import("./tema");
  m.iniciarTema();
  expect(document.documentElement.dataset.tema).toBe("oscuro");
});

async function entrar() {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo crearCliente={() => new ClienteDemo(() => Promise.resolve())} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("table");
  return u;
}

test("el pie del menú dice «Tema: Oscuro · Claro · Sistema», solo texto, con Sistema marcado", async () => {
  sistemaConColor(false);
  await entrar();
  const grupo = screen.getByRole("group", { name: "Tema de la interfaz" });
  expect(grupo.textContent).toBe("Tema:Oscuro·Claro·Sistema");
  expect(grupo.querySelector("svg, img")).toBeNull();
  expect(grupo.closest(".menu__pie")).not.toBeNull();
  const botones = within(grupo).getAllByRole("button");
  expect(botones.map((b) => b.textContent)).toEqual(["Oscuro", "Claro", "Sistema"]);
  expect(botones.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false", "true"]);
});

test("elegir un tema lo aplica, lo recuerda y lo marca", async () => {
  sistemaConColor(false);
  const u = await entrar();
  const grupo = screen.getByRole("group", { name: "Tema de la interfaz" });
  await u.click(within(grupo).getByRole("button", { name: "Claro" }));
  expect(document.documentElement.dataset.tema).toBe("claro");
  expect(localStorage.getItem(CLAVE_TEMA)).toBe("claro");
  expect(within(grupo).getByRole("button", { name: "Claro" })).toHaveAttribute("aria-pressed", "true");
  expect(within(grupo).getByRole("button", { name: "Sistema" })).toHaveAttribute("aria-pressed", "false");
  await u.click(within(grupo).getByRole("button", { name: "Oscuro" }));
  expect(document.documentElement.dataset.tema).toBe("oscuro");
  expect(localStorage.getItem(CLAVE_TEMA)).toBe("oscuro");
});

test("la elección guardada se muestra marcada al abrir de nuevo", async () => {
  sistemaConColor(false);
  localStorage.setItem(CLAVE_TEMA, "claro");
  await entrar();
  const grupo = screen.getByRole("group", { name: "Tema de la interfaz" });
  expect(within(grupo).getByRole("button", { name: "Claro" })).toHaveAttribute("aria-pressed", "true");
});

test("al imprimir el selector no se ve y el papel no depende del tema", () => {
  const css = readFileSync(join(__dirname, "tema.css"), "utf-8");
  expect(css).toMatch(/@media print\s*\{\s*\.tema\s*\{\s*display:\s*none\s*!important/);
  const tokens = readFileSync(join(__dirname, "..", "estilos", "tokens.css"), "utf-8");
  expect(tokens.slice(tokens.indexOf("@media print"))).toContain(":root[data-tema]");
});
