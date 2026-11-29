import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import type { ClienteSara } from "../api/cliente";
import { ErrorApi, MENSAJES } from "../api/errores";
import type { ExpedienteSalida } from "../api/tipos";
import { ClienteDemo } from "../demo/clienteDemo";
import { SimulacionDemo } from "./ProgresoInvestigacion";

const sinEspera = () => Promise.resolve();

async function abrirFormulario(cliente: ClienteSara, modoDemo: boolean) {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo={modoDemo} crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await u.click(await screen.findByRole("button", { name: "Investigar alerta" }));
  return u;
}

async function investigar(u: ReturnType<typeof userEvent.setup>, id: string) {
  await u.type(screen.getByLabelText(/Id de la alerta/), id);
  await u.click(screen.getByRole("button", { name: "Investigar" }));
}

const marcadas = () => document.querySelectorAll('.progreso__lista li[data-marcada="si"]').length;

test("simulación: marca las diligencias una a una cada 600 ms y luego abre el caso", async () => {
  const caso = await new ClienteDemo(sinEspera).obtenerCaso("demo-0007");
  const alTerminar = vi.fn();
  vi.useFakeTimers();
  try {
    render(<SimulacionDemo caso={caso} alTerminar={alTerminar} />);
    expect(screen.getByText(/Simulación de demostración/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(marcadas()).toBe(0);
    await act(() => vi.advanceTimersByTimeAsync(599));
    expect(marcadas()).toBe(0);
    for (let i = 1; i <= 5; i++) {
      await act(() => vi.advanceTimersByTimeAsync(i === 1 ? 1 : 600));
      expect(marcadas()).toBe(i);
    }
    expect(alTerminar).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole("listitem")[2]).toHaveTextContent("No aplicable"); // estado real
  } finally {
    vi.useRealTimers();
  }
});

test("demo: aparece la simulación rotulada y al terminar se abre el expediente", async () => {
  const u = await abrirFormulario(new ClienteDemo(sinEspera), true);
  await investigar(u, "DEMO-NUEVA-1");
  expect(await screen.findByText(/Simulación de demostración/)).toBeInTheDocument();
  expect(window.location.pathname).toBe("/casos");
  expect(await screen.findByRole("article", {}, { timeout: 6000 })).toBeInTheDocument();
  expect(window.location.pathname).toBe("/casos/DEMO-NUEVA-1");
}, 15000);

test("modo real: 5 diligencias pendientes y reloj; sin avance falso ni simulación", async () => {
  const demo = new ClienteDemo(sinEspera);
  let resolver: (c: ExpedienteSalida) => void = () => undefined;
  demo.investigar = () => new Promise((r) => { resolver = r; });
  const u = await abrirFormulario(demo, false);
  await investigar(u, "alerta-real-1");
  expect(screen.getByText(/Puede tardar hasta 90 segundos/)).toBeInTheDocument();
  expect(screen.queryByText(/Simulación de demostración/)).not.toBeInTheDocument();
  const lista = document.querySelector<HTMLElement>(".progreso__lista")!;
  expect(within(lista).getAllByText("Pendiente")).toHaveLength(5);
  expect(screen.getByRole("timer")).toHaveTextContent("0");
  await act(() => new Promise((r) => setTimeout(r, 1400)));
  expect(Number(screen.getByRole("timer").textContent)).toBeGreaterThanOrEqual(1);
  expect(marcadas()).toBe(0);
  const caso = await new ClienteDemo(sinEspera).obtenerCaso("demo-0003");
  await act(async () => resolver(caso));
  expect(window.location.pathname).toBe("/casos/demo-0003");
}, 15000);

test("modo real: 504 con mensaje claro y sin progreso colgado", async () => {
  const demo = new ClienteDemo(sinEspera);
  demo.investigar = async () => {
    throw new ErrorApi("tiempo_agotado", MENSAJES.tiempo_agotado, 504);
  };
  const u = await abrirFormulario(demo, false);
  await investigar(u, "alerta-lenta");
  expect(await screen.findByRole("alert")).toHaveTextContent("superó el tiempo máximo");
  expect(document.querySelector(".progreso")).toBeNull();
});
