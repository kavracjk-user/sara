import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "./App";
import { ClienteDemo } from "./demo/clienteDemo";

async function entrarEn(ruta: string) {
  window.history.pushState({}, "", ruta);
  render(<App modoDemo crearCliente={() => new ClienteDemo(() => Promise.resolve())} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("navigation", { name: "Secciones" });
  return u;
}

test("«/» redirige a /casos", async () => {
  await entrarEn("/");
  expect(await screen.findByRole("heading", { name: "Casos investigados" })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/casos");
});

test("se navega entre Casos, Exportación y un expediente", async () => {
  const u = await entrarEn("/casos");
  await u.click(screen.getByRole("link", { name: "Exportación" }));
  expect(await screen.findByRole("heading", { name: "Exportar los casos" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Exportación" })).toHaveAttribute("aria-current", "page");
  await u.click(screen.getByRole("link", { name: "Casos" }));
  await u.click(await screen.findByRole("link", { name: "C-0003" }));
  expect(await screen.findByRole("article", { name: "Expediente C-0003" })).toBeInTheDocument();
  await u.click(screen.getByRole("link", { name: /Volver a la lista/ }));
  expect(window.location.pathname).toBe("/casos");
});

test("ruta desconocida: 404 diseñado con salida", async () => {
  const u = await entrarEn("/no/existe");
  expect(screen.getByRole("heading", { name: "Esta página no está en el archivo" })).toBeInTheDocument();
  await u.click(screen.getByRole("link", { name: "Ir a la lista de casos" }));
  expect(await screen.findByRole("heading", { name: "Casos investigados" })).toBeInTheDocument();
});

test("con teclado: el primer foco es «Saltar al contenido» y apunta al contenido", async () => {
  const u = await entrarEn("/casos");
  (document.activeElement as HTMLElement | null)?.blur();
  await u.tab();
  const saltar = screen.getByRole("link", { name: "Saltar al contenido" });
  expect(saltar).toHaveFocus();
  expect(saltar).toHaveAttribute("href", "#contenido");
  expect(document.getElementById("contenido")?.tagName).toBe("MAIN");
});

test("Salir vuelve a la pantalla de entrada", async () => {
  const u = await entrarEn("/exportacion");
  await u.click(screen.getByRole("button", { name: "Salir" }));
  expect(screen.getByLabelText("Clave de API")).toBeInTheDocument();
});

// Contraste calculado sobre los tokens (WCAG 2.1: 4.5:1 en texto, 3:1 en bordes de control).
function luminancia(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contraste(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

test("contraste AA de los pares de color que usa la interfaz", () => {
  const css = readFileSync(join(__dirname, "estilos", "tokens.css"), "utf-8");
  const token = (n: string) => new RegExp(`--${n}:\\s*(#[0-9a-fA-F]{6})`).exec(css)![1]!;
  const texto: [string, string][] = [];
  for (const fondo of ["fondo", "hoja", "formulario", "manila"]) {
    texto.push(["tinta", fondo], ["secundario", fondo]);
  }
  texto.push(["sello", "hoja"], ["hoja", "tinta"]);
  for (const [a, b] of texto) {
    expect(contraste(token(a), token(b)), `${a} sobre ${b}`).toBeGreaterThanOrEqual(4.5);
  }
  for (const fondo of ["hoja", "formulario", "fondo"]) {
    expect(contraste(token("secundario"), token(fondo))).toBeGreaterThanOrEqual(3);
  }
});
