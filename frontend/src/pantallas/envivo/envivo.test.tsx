/** Modo «En vivo», con temporizadores simulados. La API es el adaptador demo, envuelto
 * para contar consultas y provocar fallos o llegadas. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { revisarExpediente } from "../../api/contrato";
import { ErrorApi, MENSAJES } from "../../api/errores";
import type { FiltrosCasos } from "../../api/tipos";
import { ClienteDemo, LLEGADAS_SIMULADAS, MARCA_SIMULADA } from "../../demo/clienteDemo";
import { anotar, type MemoriaLlegadas } from "./estado";
import { esperaTrasFallos, limitarIntervalo } from "./sondeo";

function espia() {
  const demo = new ClienteDemo(() => Promise.resolve());
  const estado = { consultas: [] as FiltrosCasos[], fallar: null as ErrorApi | null,
    colgar: false };
  const original = demo.listarCasos.bind(demo);
  demo.listarCasos = async (f: FiltrosCasos = {}) => {
    if ((f.tamano ?? 0) === 1) return original(f); // la comprobación de la clave al entrar
    estado.consultas.push(f);
    if (estado.colgar) return new Promise<never>(() => undefined);
    if (estado.fallar) throw estado.fallar;
    return original(f);
  };
  return { demo, estado };
}

let oculto = false;
beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(new Date("2026-12-01T12:00:00Z"));
  oculto = false;
  Object.defineProperty(document, "visibilityState", {
    configurable: true, get: () => (oculto ? "hidden" : "visible"),
  });
});
afterEach(() => {
  vi.useRealTimers();
});

const pasar = (ms: number) => act(async () => {
  await vi.advanceTimersByTimeAsync(ms);
});

function visibilidad(valor: "hidden" | "visible") {
  oculto = valor === "hidden";
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
}

async function abrirLista(demo: ClienteDemo, modoDemo = false) {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo={modoDemo} crearCliente={() => demo} />);
  const u = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
  fireEvent.change(screen.getByLabelText("Seudónimo de analista"), { target: { value: "analista-01" } });
  if (!modoDemo) {
    fireEvent.change(screen.getByLabelText("Clave de API"), { target: { value: "clave-de-prueba" } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
  await pasar(50);
  screen.getByRole("link", { name: "C-0001" });
  return u;
}

const interruptor = () => screen.getByRole("switch", { name: "En vivo" });
async function encender() {
  fireEvent.click(interruptor());
  await pasar(0);
}
const fila = (numero: string) => screen.getByRole("link", { name: numero }).closest("tr")!;
const barra = () => screen.getByRole("region", { name: "Modo en vivo" });

test("apagado por defecto: no consulta nada por su cuenta", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  const antes = estado.consultas.length;
  await pasar(30_000);
  expect(estado.consultas).toHaveLength(antes);
  expect(interruptor()).toHaveAttribute("aria-checked", "false");
  expect(barra()).toHaveTextContent("no se actualiza sola");
});

test("encendido consulta cada 3 s, con los mismos parámetros, y dice hace cuánto", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  const antes = estado.consultas.length;
  await encender();
  await pasar(2_900);
  expect(estado.consultas).toHaveLength(antes);
  await pasar(200);
  expect(estado.consultas).toHaveLength(antes + 1);
  expect(estado.consultas.at(-1)).toEqual({ pagina: 1, tamano: 100 });
  expect(barra()).toHaveTextContent("Actualizado hace 0 s");
  await pasar(2_000);
  expect(barra()).toHaveTextContent("Actualizado hace 2 s");
  await pasar(7_000);                               // a los 12,1 s: 3, 6, 9 y 12
  expect(estado.consultas).toHaveLength(antes + 4);
});

test("el intervalo se puede cambiar y nunca baja de 2 s", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  fireEvent.change(screen.getByLabelText("Intervalo de actualización"), { target: { value: "2" } });
  await pasar(0);
  const antes = estado.consultas.length;
  await pasar(6_100);
  expect(estado.consultas).toHaveLength(antes + 3);
  expect([...screen.getByLabelText<HTMLSelectElement>("Intervalo de actualización").options]
    .map((o) => Number(o.value))).toEqual([2, 3, 5, 10]);
  expect([limitarIntervalo(0), limitarIntervalo(1), limitarIntervalo(NaN)]).toEqual([2, 2, 3]);
});

test("se pausa con la pestaña oculta y al volver reanuda sin ráfaga", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  await pasar(3_100);
  const antes = estado.consultas.length;
  visibilidad("hidden");
  await pasar(60_000);
  expect(estado.consultas).toHaveLength(antes);
  visibilidad("visible");
  await pasar(10);
  expect(estado.consultas).toHaveLength(antes + 1);
  // Ocultar y mostrar muy seguido no dispara consultas de más.
  for (let i = 0; i < 5; i++) {
    visibilidad("hidden");
    visibilidad("visible");
    await pasar(50);
  }
  expect(estado.consultas).toHaveLength(antes + 1);
});

test("se pausa al abrir un expediente, se reanuda al volver y para al salir", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  fireEvent.click(screen.getByRole("link", { name: "C-0002" }));
  await pasar(100);
  const enExpediente = estado.consultas.length;
  await pasar(20_000);
  expect(estado.consultas).toHaveLength(enExpediente);
  fireEvent.click(screen.getByRole("link", { name: /Volver a la lista/ }));
  await pasar(100);
  expect(interruptor()).toHaveAttribute("aria-checked", "true");
  const alVolver = estado.consultas.length;
  await pasar(3_100);
  expect(estado.consultas).toHaveLength(alVolver + 1);
  fireEvent.click(screen.getByRole("button", { name: "Salir" }));
  await pasar(20_000);
  expect(estado.consultas).toHaveLength(alVolver + 1);
});

test("nunca hay dos consultas a la vez", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  estado.colgar = true;
  const antes = estado.consultas.length;
  await pasar(30_000);
  visibilidad("hidden");
  visibilidad("visible");
  await pasar(30_000);
  expect(estado.consultas).toHaveLength(antes + 1);
});

test("un caso nuevo aparece solo, con marca NUEVO durante 8 s y contador", async () => {
  const { demo } = espia();
  await abrirLista(demo);
  await encender();
  expect(screen.queryByText("NUEVO")).not.toBeInTheDocument();
  await demo.investigar("DEMO-NUEVA-1");
  await pasar(3_100);
  expect(fila("C-0009")).toHaveClass("lista__fila--nueva");
  expect(within(fila("C-0009")).getByText("NUEVO")).toBeInTheDocument();
  expect(screen.getAllByText("NUEVO")).toHaveLength(1);
  expect(barra()).toHaveTextContent("1 caso nuevo desde que abriste");
  await pasar(7_000);
  expect(screen.getByText("NUEVO")).toBeInTheDocument();
  await pasar(2_000);
  expect(screen.queryByText("NUEVO")).not.toBeInTheDocument();
  expect(fila("C-0009")).not.toHaveClass("lista__fila--nueva");
  await demo.investigar("DEMO-NUEVA-2");
  await pasar(3_100);
  expect(barra()).toHaveTextContent("2 casos nuevos desde que abriste");
});

test("cambiar de filtro no convierte casos antiguos en nuevos", async () => {
  const { demo } = espia();
  await abrirLista(demo);
  await encender();
  fireEvent.click(screen.getByRole("button", { name: "Baja" }));
  await pasar(3_500);
  fireEvent.click(screen.getByRole("button", { name: "Todas" }));
  await pasar(3_500);
  expect(screen.queryByText("NUEVO")).not.toBeInTheDocument();
  expect(barra()).not.toHaveTextContent("desde que abriste");
});

test("la memoria de llegadas: lo anterior a la primera carga nunca es nuevo", () => {
  const caso = (id: string, t0: string) => ({ id, t0 }) as never;
  const m: MemoriaLlegadas = { base: null, conocidos: new Set() };
  expect(anotar(m, [caso("a", "2026-12-01T10:00:00Z")])).toEqual([]);
  expect(anotar(m, [caso("viejo", "2026-12-01T09:00:00Z"), caso("b", "2026-12-01T10:00:01Z")]))
    .toEqual(["b"]);
  expect(anotar(m, [caso("b", "2026-12-01T10:00:01Z")])).toEqual([]);
  const vacia: MemoriaLlegadas = { base: null, conocidos: new Set() };
  anotar(vacia, []); // demo recién reiniciada
  expect(anotar(vacia, [caso("primero", "2026-12-01T10:00:00Z")])).toEqual(["primero"]);
});

test("mientras se usa la lista no se mueve; al soltarla se aplica", async () => {
  const { demo } = espia();
  await abrirLista(demo);
  await encender();
  const hoja = screen.getByRole("region", { name: "Registro de casos" });
  const orden = () => [...hoja.querySelectorAll(".lista__numero")].map((a) => a.textContent);
  const antes = orden();
  await demo.investigar("DEMO-NUEVA-1");
  for (let t = 0; t < 6; t++) {   // el puntero se mueve sobre la lista
    fireEvent.pointerMove(hoja);
    await pasar(1_000);
  }
  expect(orden()).toEqual(antes);
  expect(screen.getByRole("button", { name: "Mostrar 1 caso nuevo" })).toBeInTheDocument();
  expect(screen.queryByText("NUEVO")).not.toBeInTheDocument();
  await pasar(5_000);             // quieto: ya no está interactuando
  expect(orden()).toContain("C-0009");
  expect(screen.getByText("NUEVO")).toBeInTheDocument(); // los 8 s cuentan desde que se ve
  expect(screen.queryByRole("button", { name: /Mostrar 1/ })).not.toBeInTheDocument();
});

test("el botón muestra lo retenido enseguida, y salir de la lista la suelta", async () => {
  const { demo } = espia();
  await abrirLista(demo);
  await encender();
  const hoja = screen.getByRole("region", { name: "Registro de casos" });
  await demo.investigar("DEMO-NUEVA-1");
  await pasar(2_000);
  fireEvent.keyDown(hoja);
  await pasar(1_100);
  fireEvent.click(screen.getByRole("button", { name: "Mostrar 1 caso nuevo" }));
  await pasar(0);
  expect(fila("C-0009")).toBeInTheDocument();
});

test("si la API falla: aviso discreto, esperas crecientes y recuperación", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  estado.fallar = new ErrorApi("red", MENSAJES.red);
  const base = estado.consultas.length;
  await pasar(3_100);                                   // 1.er fallo
  expect(estado.consultas).toHaveLength(base + 1);
  expect(barra()).toHaveTextContent("No se pudo actualizar la lista. Nuevo intento en 6 s.");
  expect(screen.getByRole("link", { name: "C-0001" })).toBeInTheDocument(); // la lista se queda
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  await pasar(6_000);                                   // 2.º
  expect(estado.consultas).toHaveLength(base + 2);
  expect(barra()).toHaveTextContent("Nuevo intento en 12 s.");
  await pasar(11_000);
  expect(estado.consultas).toHaveLength(base + 2);
  await pasar(1_100);                                   // 3.º
  expect(estado.consultas).toHaveLength(base + 3);
  estado.fallar = null;
  await pasar(24_100);
  expect(barra()).not.toHaveTextContent("No se pudo actualizar");
  const recuperado = estado.consultas.length;
  await pasar(3_100);
  expect(estado.consultas).toHaveLength(recuperado + 1); // vuelve al ritmo normal
  expect([1, 2, 3, 10].map((n) => esperaTrasFallos(3000, n))).toEqual([6000, 12000, 24000, 60000]);
});

test("con la clave rechazada se apaga y no insiste", async () => {
  const { demo, estado } = espia();
  await abrirLista(demo);
  await encender();
  estado.fallar = new ErrorApi("no_autorizado", MENSAJES.no_autorizado, 401);
  await pasar(3_100);
  const consultas = estado.consultas.length;
  await pasar(120_000);
  expect(estado.consultas).toHaveLength(consultas);
  expect(interruptor()).toHaveAttribute("aria-checked", "false");
  expect(barra()).toHaveTextContent("Sal y vuelve a entrar");
});

test("panel Actividad: plegado; las 5 llegadas más recientes de lo cargado", async () => {
  const { demo } = espia();
  await abrirLista(demo);
  const panel = screen.getByRole("region", { name: "Actividad" });
  const boton = within(panel).getByRole("button");
  expect(boton).toHaveAttribute("aria-expanded", "false");
  expect(within(panel).queryAllByRole("listitem")).toHaveLength(0);
  fireEvent.click(boton);
  const filas = within(panel).getAllByRole("listitem");
  expect(filas).toHaveLength(5);
  expect(filas[0]).toHaveTextContent("2026-11-24 16:20:00 UTC");
  expect(filas[0]).toHaveTextContent("99999");
  expect(filas[0]).toHaveTextContent("pc-analista");
  expect(filas[0]).toHaveTextContent("Información insuficiente");
  expect(filas[4]).toHaveTextContent("2026-11-21 08:15:00 UTC");
});

test("demo ficticia: las llegadas se simulan solas y van rotuladas", async () => {
  const { demo } = espia();
  await abrirLista(demo, true);
  await pasar(20_000);                       // apagado: no llega nada
  expect(screen.queryByRole("link", { name: "C-0009" })).not.toBeInTheDocument();
  await encender();
  expect(barra()).toHaveTextContent("Las llegadas son simuladas: casos ficticios");
  await pasar(12_100);
  expect(fila("C-0009")).toHaveClass("lista__fila--nueva");
  await pasar(9_000);
  expect(fila("C-0010")).toBeInTheDocument();
  const nuevo = await demo.obtenerCaso("demo-vivo-1");
  expect(nuevo.alerta.regla_descripcion).toContain(MARCA_SIMULADA);
  expect(revisarExpediente(nuevo)).toEqual([]);
});

test("las llegadas simuladas tienen ritmo, prioridades distintas y se agotan", async () => {
  const demo = new ClienteDemo(() => Promise.resolve());
  const total = async () => (await demo.listarCasos({ tamano: 100 })).total;
  demo.simularLlegada(0);
  demo.simularLlegada(5_999);
  expect(await total()).toBe(8);
  demo.simularLlegada(6_000);
  demo.simularLlegada(14_999);
  expect(await total()).toBe(9);
  for (let t = 15_000; t < 120_000; t += 3_000) demo.simularLlegada(t);
  expect(await total()).toBe(8 + LLEGADAS_SIMULADAS.length);
  expect(new Set(LLEGADAS_SIMULADAS.map((s) => s.prioridad)))
    .toEqual(new Set(["Alta", "Media", "Baja", "Información insuficiente"]));
  demo.restablecer();
  expect(await total()).toBe(8);
});

test("movimiento reducido: las animaciones solo existen sin esa preferencia", () => {
  const css = readFileSync(join(__dirname, "en-vivo.css"), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
  const cabecera = "@media screen and (prefers-reduced-motion: no-preference)";
  const i = css.indexOf(cabecera);
  expect(i).toBeGreaterThanOrEqual(0);
  let nivel = 0;
  let fin = i;
  for (let j = css.indexOf("{", i); j < css.length; j++) {
    if (css[j] === "{") nivel++;
    if (css[j] === "}" && --nivel === 0) {
      fin = j + 1;
      break;
    }
  }
  const dentro = css.slice(i, fin);
  const fuera = css.slice(0, i) + css.slice(fin);
  expect(dentro).toContain("animation: sello-llega");
  expect(dentro).toContain("animation: fila-llega");
  expect(fuera).not.toMatch(/(animation|transition)\s*:/);
  expect(fuera).toContain(".marca-nuevo"); // la marca NUEVO no depende del movimiento
  expect(css).not.toContain("--sello");
});
