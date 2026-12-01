/** Usabilidad del formulario: aviso de decisión repetida, justificación y faltantes. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { ClienteDemo } from "../../demo/clienteDemo";
import { AVISO_REPETIDA } from "./Decision";
import { ALTO_MAX_PX, ALTO_MIN_PX, altoJustificacion, LINEA_PX } from "./justificacion";

const TEXTO = "Fallos repetidos desde una IP externa (prueba).";

async function abrir() {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo={false} crearCliente={() => new ClienteDemo(() => Promise.resolve())} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await u.click(await screen.findByRole("link", { name: "C-0001" }));
  await screen.findByRole("article");
  return u;
}

const campo = () => screen.getByLabelText<HTMLTextAreaElement>("Justificación (obligatoria)");
const prioridad = () => screen.getByLabelText("Prioridad considerada por ti");
const revisar = () => screen.getByRole("button", { name: "Revisar y registrar" });

async function repetirDecision() {
  const u = await abrir();
  for (let vez = 0; vez < 2; vez++) {
    await u.click(screen.getByRole("radio", { name: "Escalar" }));
    await u.selectOptions(prioridad(), "Alta");
    await u.clear(campo());
    await u.type(campo(), TEXTO);
    await u.click(revisar());
    await u.click(screen.getByRole("button", { name: "Confirmar y registrar" }));
    if (vez === 0) await screen.findByText("Registrado");
  }
  await screen.findByText(AVISO_REPETIDA);
  return u;
}

test("aviso de decisión repetida: texto corto, icono, alerta y lo escrito intacto", async () => {
  await repetirDecision();
  expect(AVISO_REPETIDA).toBe("Ya registraste esta misma decisión. Cambia la decisión, la "
    + "prioridad o la justificación para registrar otra.");
  const aviso = screen.getByRole("alert");
  expect(aviso).toHaveClass("decision__repetida");
  const icono = aviso.querySelector(".decision__icono")!;
  expect(icono).toHaveTextContent("!");
  expect(icono).toHaveAttribute("aria-hidden", "true");
  expect(aviso.nextElementSibling).toBe(revisar());
  expect(campo()).toHaveValue(TEXTO);
  expect(prioridad()).toHaveValue("Alta");
  expect(screen.getByRole("radio", { name: "Escalar" })).toBeChecked();
});

test.each([
  ["la decisión", (u: ReturnType<typeof userEvent.setup>) =>
    u.click(screen.getByRole("radio", { name: "Descartar" }))],
  ["la prioridad", (u: ReturnType<typeof userEvent.setup>) =>
    u.selectOptions(prioridad(), "Media")],
  ["la justificación", (u: ReturnType<typeof userEvent.setup>) => u.type(campo(), " más")],
])("el aviso no se va al pulsar «Revisar»; se va al modificar %s", async (_n, cambiar) => {
  const u = await repetirDecision();
  await u.click(revisar()); // sin cambios: el aviso sigue
  expect(screen.getByText(AVISO_REPETIDA)).toBeInTheDocument();
  await u.click(screen.getByRole("button", { name: "Volver a editar" }));
  expect(screen.getByText(AVISO_REPETIDA)).toBeInTheDocument();
  await cambiar(u);
  expect(screen.queryByText(AVISO_REPETIDA)).not.toBeInTheDocument();
});

test("campos vacíos: texto bajo cada campo y marca en el campo", async () => {
  const u = await abrir();
  await u.click(revisar());
  const bajo = (control: Element, texto: string) => {
    const mensaje = screen.getByText(texto);
    expect(control.compareDocumentPosition(mensaje) & Node.DOCUMENT_POSITION_FOLLOWING)
      .toBeTruthy();
    expect(mensaje).toHaveAttribute("role", "alert");
  };
  const grupo = screen.getByRole("group", { name: "Decisión" });
  bajo(grupo, "Elige una decisión");
  bajo(prioridad(), "Elige una prioridad");
  bajo(campo(), "La justificación debe tener al menos 20 caracteres");
  expect(grupo).toHaveClass("decision__grupo--falta");
  expect(prioridad()).toHaveAttribute("aria-invalid", "true");
  expect(campo()).toHaveAttribute("aria-invalid", "true");
});

test("el campo crece de 6 a 12 líneas y luego tiene scroll interno", () => {
  expect(altoJustificacion(20)).toBe(ALTO_MIN_PX);
  expect(altoJustificacion(8 * LINEA_PX + 12)).toBe(8 * LINEA_PX + 15);
  expect(altoJustificacion(5000)).toBe(ALTO_MAX_PX);
  expect([ALTO_MIN_PX, ALTO_MAX_PX]).toEqual([141, 267]);
});

test("al escribir se ajusta el alto; si se redimensiona a mano, se respeta", async () => {
  const u = await abrir();
  let contenido = 150;
  Object.defineProperty(campo(), "scrollHeight", { configurable: true, get: () => contenido });
  expect(campo()).toHaveAttribute("rows", "6");
  await u.type(campo(), "a");
  expect(campo().style.height).toBe("153px");
  contenido = 900;
  await u.type(campo(), "b");
  expect(campo().style.height).toBe(`${ALTO_MAX_PX}px`);
  campo().style.height = "400px"; // arrastre del analista
  await u.type(campo(), "c");
  expect(campo().style.height).toBe("400px");
  expect(screen.getByText(/3 \/ 2000 · mínimo 20/)).toBeInTheDocument();
  await u.clear(campo()); // vacío: vuelve al alto inicial
  expect(campo().style.height).toBe("");
});

const css = (ruta: string) =>
  readFileSync(join(__dirname, ruta), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "").toLowerCase();
const regla = (hoja: string, selector: string) => {
  const i = hoja.indexOf(selector + " {");
  expect(i, selector).toBeGreaterThanOrEqual(0);
  return hoja.slice(i, hoja.indexOf("}", i));
};

test("las medidas del CSS coinciden con las del código y no hay alto fijo en pantalla ancha", () => {
  const hoja = css("expediente.css");
  const base = regla(hoja, ".decision textarea");
  expect(base).toContain(`line-height: ${LINEA_PX / 16}rem`);
  expect(base).toContain(`min-height: ${ALTO_MIN_PX / 16}rem`);
  expect(base).toContain("resize: vertical");
  expect(base).toContain("width: 100%");
  expect(hoja).not.toMatch(/\.expediente__panel \.decision textarea/);
});

function contraste(a: string, b: string): number {
  const luz = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [luz(a), luz(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

test("el aviso es ámbar, con contraste AA y sin rojo", () => {
  const tokens = css("../../estilos/tokens.css");
  const color = (n: string) => new RegExp(`--${n}: (#[0-9a-f]{6})`).exec(tokens)![1]!;
  expect(color("aviso-fondo")).toBe("#26221a"); // ámbar tenue (tema oscuro)
  expect(color("aviso-borde")).toBe("#9c8449");
  expect(contraste(color("tinta"), color("aviso-fondo"))).toBeGreaterThanOrEqual(4.5);
  expect(contraste(color("fondo"), color("aviso-borde"))).toBeGreaterThanOrEqual(4.5); // el «!»
  const hoja = css("expediente.css");
  for (const selector of [".decision__repetida", ".decision__icono"]) {
    expect(regla(hoja, selector)).not.toContain("--sello");
  }
  expect(regla(hoja, ".decision__repetida")).toContain("border-left: 0.375rem solid var(--aviso-borde)");
});

test("al imprimir, la tabla de criterios puede fluir: solo no se parten sus filas", () => {
  const hoja = css("impresion.css");
  const evitar = /\.ficha,[^{]*\{\s*break-inside: avoid;/.exec(hoja)![0];
  const selectores = evitar.slice(0, evitar.indexOf("{")).split(",").map((s) => s.trim());
  expect(selectores).toContain(".expediente__matriz tr");
  expect(selectores).not.toContain(".expediente__matriz");
  expect(selectores).not.toContain(".expediente__secciones > section");
});
