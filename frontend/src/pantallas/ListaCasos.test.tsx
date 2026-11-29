import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import type { ClienteSara } from "../api/cliente";
import { ErrorApi, MENSAJES } from "../api/errores";
import type { ListaCasos } from "../api/tipos";
import { ClienteDemo } from "../demo/clienteDemo";

const sinEspera = () => Promise.resolve();

async function entrarCon(crear: () => ClienteSara) {
  render(<App modoDemo={false} crearCliente={crear} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByText(/Analista: analista-01/);
  return u;
}

const filas = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);

beforeEach(() => window.history.pushState({}, "", "/"));

test("muestra el registro con número, fecha, agente, regla, prioridad y estado", async () => {
  await entrarCon(() => new ClienteDemo(sinEspera));
  expect(await screen.findByRole("table")).toBeInTheDocument();
  expect(filas()).toHaveLength(8);
  expect(screen.getByText("8 casos", { selector: "strong" })).toBeInTheDocument();
  const primera = filas()[0]!;
  expect(within(primera).getByRole("link", { name: "C-0001" })).toHaveClass("mono");
  expect(within(primera).getByText(/2026-11-20 09:12 UTC/)).toBeInTheDocument();
  expect(screen.getByText(/La prioridad es una sugerencia de SARA/)).toBeInTheDocument();
});

test("Información insuficiente se muestra como tal, con su motivo, y nunca como Baja", async () => {
  await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  const del099 = filas().find((f) => within(f).queryByText("agente 099"))!;
  expect(within(del099).getByText("Información insuficiente")).toHaveClass("sello--insuficiente");
  expect(within(del099).queryByText("Baja")).not.toBeInTheDocument();
  expect(await within(del099).findByText("El activo no figura en el catálogo local."))
    .toBeInTheDocument();
});

test("filtro por prioridad y por estado de revisión", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  await u.click(screen.getByRole("button", { name: "Alta" }));
  await waitFor(() => expect(filas()).toHaveLength(2));
  expect(filas().every((f) => within(f).queryByText("Alta"))).toBe(true);

  await u.click(screen.getByRole("button", { name: "Todas" }));
  await u.selectOptions(screen.getByLabelText("Estado de revisión"), "pendiente");
  await waitFor(() => expect(filas()).toHaveLength(5));
  expect(filas().every((f) => within(f).queryByText("Pendiente de decisión"))).toBe(true);

  await u.selectOptions(screen.getByLabelText("Estado de revisión"), "escalar");
  await waitFor(() => expect(filas()).toHaveLength(1));
  expect(within(filas()[0]!).getByText("Decidido: Escalar")).toBeInTheDocument();
});

test("búsqueda por número de caso o por agente; sin coincidencias", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  const buscar = screen.getByLabelText("Buscar por número de caso o agente");
  await u.type(buscar, "C-0005");
  expect(filas()).toHaveLength(1);
  await u.clear(buscar);
  await u.type(buscar, "pc-nuevo");
  expect(filas()).toHaveLength(1);
  await u.clear(buscar);
  await u.type(buscar, "no-existe");
  expect(screen.queryByRole("table")).not.toBeInTheDocument();
  expect(screen.getByText("Ningún caso coincide con los filtros.")).toBeInTheDocument();
});

test("estado de carga y estado vacío", async () => {
  let liberar: (l: ListaCasos) => void = () => undefined;
  let llamadas = 0;
  const cliente = {
    salud: async () => ({ estado: "ok", dependencias: {} }),
    listarCasos: () => {
      llamadas += 1;
      if (llamadas === 1) return Promise.resolve({ pagina: 1, tamano: 1, total: 0, casos: [] });
      return new Promise<ListaCasos>((r) => { liberar = r; });
    },
  } as unknown as ClienteSara;
  await entrarCon(() => cliente);
  expect(await screen.findByText("Abriendo el archivo de casos…")).toBeInTheDocument();
  liberar({ pagina: 1, tamano: 100, total: 0, casos: [] });
  expect(await screen.findByText("El archivo no tiene casos todavía.")).toBeInTheDocument();
});

test("estado de error con reintento", async () => {
  let llamadas = 0;
  const cliente = {
    salud: async () => ({ estado: "ok", dependencias: {} }),
    listarCasos: async () => {
      llamadas += 1;
      if (llamadas === 2) throw new ErrorApi("red", MENSAJES.red);
      return { pagina: 1, tamano: 100, total: 0, casos: [] };
    },
  } as unknown as ClienteSara;
  const u = await entrarCon(() => cliente);
  const alerta = await screen.findByRole("alert");
  expect(alerta).toHaveTextContent("No se pudo abrir el archivo de casos.");
  expect(alerta).toHaveTextContent("No hay respuesta del servidor");
  await u.click(within(alerta).getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText("El archivo no tiene casos todavía.")).toBeInTheDocument();
});

test("Investigar alerta: 409 lleva al caso existente", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  await u.click(screen.getByRole("button", { name: "Investigar alerta" }));
  await u.type(screen.getByLabelText(/Id de la alerta/), "demo-0003");
  await u.click(screen.getByRole("button", { name: "Investigar" }));
  expect(await screen.findByText("demo-0003")).toBeInTheDocument();
  expect(window.location.pathname).toBe("/casos/demo-0003");
});

test("Investigar alerta: 504 con mensaje claro; 404; y éxito abre el caso nuevo", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  await u.click(screen.getByRole("button", { name: "Investigar alerta" }));
  const campo = screen.getByLabelText(/Id de la alerta/);
  await u.type(campo, "DEMO-LENTA");
  await u.click(screen.getByRole("button", { name: "Investigar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "superó el tiempo máximo y no se creó el caso");

  await u.clear(campo);
  await u.type(campo, "otra-alerta");
  await u.click(screen.getByRole("button", { name: "Investigar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("no existe en el índice");

  await u.clear(campo);
  await u.type(campo, "id con espacios");
  await u.click(screen.getByRole("button", { name: "Investigar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("de 1 a 64 caracteres");

  await u.clear(campo);
  await u.type(campo, "DEMO-NUEVA-1");
  await u.click(screen.getByRole("button", { name: "Investigar" }));
  await waitFor(() => expect(window.location.pathname).toBe("/casos/DEMO-NUEVA-1"),
    { timeout: 6000 });
}, 15000);

test("no se usan palabras de veredicto: la decisión es del analista", async () => {
  await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  const texto = document.body.textContent?.toLowerCase() ?? "";
  for (const palabra of ["veredicto", "resultado final", "dictamen"]) {
    expect(texto).not.toContain(palabra);
  }
});

test("catálogo fallido: la lista no afirma que el activo no esté catalogado", async () => {
  const demo = new ClienteDemo(sinEspera);
  const original = demo.obtenerCaso.bind(demo);
  demo.obtenerCaso = async (id) => {
    const e = await original(id);
    e.pasos = e.pasos.map((p) => p.paso === "P4_catalogo_activos" ? { ...p, estado: "fallido" } : p);
    return e;
  };
  await entrarCon(() => demo);
  await screen.findByRole("table");
  const del099 = filas().find((f) => within(f).queryByText("agente 099"))!;
  expect(await within(del099).findByText("No se pudo consultar el catálogo de activos."))
    .toBeInTheDocument();
  expect(within(del099).queryByText(/no figura/)).not.toBeInTheDocument();
});

const numeros = () => filas().map((f) => within(f).getByRole("link").textContent);
const contador = (nombre: string) =>
  within(screen.getByRole("region", { name: "Contadores de casos" }))
    .getByText(nombre, { selector: "dt" }).nextElementSibling!.textContent;

test("orden por defecto: pendientes primero (Alta, Media, Baja, insuficiente) y por fecha", async () => {
  await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  expect(numeros()).toEqual(["C-0001", "C-0007", "C-0003", "C-0008", "C-0005",
    "C-0002", "C-0006", "C-0004"]);
});

test("el analista puede cambiar el orden", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  const elegir = (v: string) => u.selectOptions(screen.getByLabelText("Ordenar por"), v);
  await elegir("recientes");
  expect(numeros()[0]).toBe("C-0008");
  await elegir("antiguos");
  expect(numeros()[0]).toBe("C-0001");
  expect(numeros()[7]).toBe("C-0008");
  await elegir("numero");
  expect(numeros()).toEqual([1, 2, 3, 4, 5, 6, 7, 8].map((i) => "C-000" + i));
  await elegir("revision");
  expect(numeros()[1]).toBe("C-0007");
});

test("contadores calculados de los casos cargados", async () => {
  const u = await entrarCon(() => new ClienteDemo(sinEspera));
  await screen.findByRole("table");
  expect(contador("Pendientes de decisión")).toBe("5");
  expect(contador("Alta pendientes")).toBe("1");
  expect(contador("Con decisión")).toBe("3");
  expect(screen.getByText(/Calculados con 8 casos cargados/)).toBeInTheDocument();
  await u.click(screen.getByRole("button", { name: "Alta" }));
  await waitFor(() => expect(filas()).toHaveLength(2));
  expect(contador("Pendientes de decisión")).toBe("1");
  expect(screen.getByText(/con los filtros puestos/)).toBeInTheDocument();
});

test("en la lista se muestra la franja «Cómo funciona», cerrada fuera de la demo", async () => {
  await entrarCon(() => new ClienteDemo(sinEspera));
  expect(await screen.findByRole("button", { name: /Cómo funciona/ }))
    .toHaveAttribute("aria-expanded", "false");
});

