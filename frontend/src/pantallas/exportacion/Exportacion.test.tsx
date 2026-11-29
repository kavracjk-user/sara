import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import { ClienteHttp, type ClienteSara } from "../../api/cliente";
import { ErrorApi, MENSAJES } from "../../api/errores";
import { ClienteDemo } from "../../demo/clienteDemo";
import { nombreArchivo } from "./archivo";

const sinEspera = () => Promise.resolve();
const blobs: Blob[] = [];
const descargas: { nombre: string; href: string }[] = [];

beforeEach(() => {
  blobs.length = 0;
  descargas.length = 0;
  URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
    blobs.push(b as Blob);
    return "blob:prueba";
  });
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    if (this.download) descargas.push({ nombre: this.download, href: this.href });
  });
});
afterEach(() => vi.restoreAllMocks());

async function abrir(crear: () => ClienteSara, modoDemo: boolean) {
  window.history.pushState({}, "", "/exportacion");
  render(<App modoDemo={modoDemo} crearCliente={crear} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await screen.findByRole("heading", { name: "Exportar los casos" });
  return u;
}

test("nombre fechado en UTC; en demo lleva el rótulo", () => {
  const momento = new Date("2026-11-29T15:30:45Z");
  expect(nombreArchivo("csv", false, momento)).toBe("sara_exportacion_20261129T1530Z.csv");
  expect(nombreArchivo("json", true, momento)).toBe("sara_DEMO-FICTICIO_exportacion_20261129T1530Z.json");
});

test("vista previa: cuentas de casos y decisiones, y aviso del insumo", async () => {
  await abrir(() => new ClienteDemo(sinEspera), true);
  const cuenta = async (texto: string) => (await screen.findByText(texto)).nextElementSibling;
  expect(await cuenta("Casos en el archivo")).toHaveTextContent("8");
  expect(await cuenta("Decisiones incluidas (la primera de cada caso)")).toHaveTextContent("3");
  expect(await cuenta("Casos sin decisión")).toHaveTextContent("5");
  expect(screen.getByText(/insumo de la evaluación comparativa \(12 pares/)).toBeInTheDocument();
  expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(9);
});

test("descarga en demo: CSV y JSON con rótulo en el nombre y en las filas", async () => {
  const u = await abrir(() => new ClienteDemo(sinEspera), true);
  await u.click(await screen.findByRole("button", { name: "Descargar archivo CSV" }));
  expect(await screen.findByText(/Archivo preparado/)).toBeInTheDocument();
  await u.click(screen.getByRole("radio", { name: "JSON" }));
  await u.click(screen.getByRole("button", { name: "Descargar archivo JSON" }));
  await screen.findByText(/Archivo preparado: .*\.json/);
  expect(descargas.map((d) => d.nombre)).toEqual([
    expect.stringMatching(/^sara_DEMO-FICTICIO_exportacion_\d{8}T\d{4}Z\.csv$/),
    expect.stringMatching(/^sara_DEMO-FICTICIO_exportacion_\d{8}T\d{4}Z\.json$/),
  ]);
  expect(descargas.every((d) => d.href === "blob:prueba")).toBe(true);
  const csv = (await blobs[0]!.text()).trim().split("\n");
  expect(csv[0]).toBe("id,numero_caso,tipo_alerta,procedimiento,t0,t1,minutos_hasta_decision,"
    + "prioridad_sugerida,decision,prioridad_considerada,completitud");
  expect(csv).toHaveLength(9);
  expect(csv.slice(1).every((l) => l.split(",")[3] === "DEMO-FICTICIO")).toBe(true);
});

test("con la API real: fetch con X-API-Key, blob y nombre fechado, sin enlace a la API", async () => {
  const pedidos: { url: string; clave: string | undefined }[] = [];
  const fila = { id: "abc", numero_caso: "C-0001", tipo_alerta: "autenticacion", procedimiento: "sara",
    t0: "2026-11-29T10:00:00+00:00", t1: null, minutos_hasta_decision: null,
    prioridad_sugerida: "Alta", decision: null, prioridad_considerada: null, completitud: 100 };
  const fetcher = (async (url: string, init?: RequestInit) => {
    pedidos.push({ url, clave: (init?.headers as Record<string, string>)["X-API-Key"] });
    const json = (c: unknown) => new Response(JSON.stringify(c), { status: 200 });
    if (url.endsWith("/salud")) return json({ estado: "ok", dependencias: {} });
    if (url.includes("/casos")) return json({ pagina: 1, tamano: 1, total: 0, casos: [] });
    return url.endsWith("formato=csv")
      ? new Response("id,numero_caso\nabc,C-0001\n", { status: 200 })
      : json({ casos: [fila] });
  }) as unknown as typeof fetch;
  const u = await abrir(() => new ClienteHttp("http://api.test", "clave-de-prueba", fetcher), false);
  await u.click(await screen.findByRole("button", { name: "Descargar archivo CSV" }));
  await screen.findByText(/Archivo preparado/);
  expect(descargas).toEqual([{ href: "blob:prueba",
    nombre: expect.stringMatching(/^sara_exportacion_\d{8}T\d{4}Z\.csv$/) }]);
  expect(await blobs[0]!.text()).toBe("id,numero_caso\nabc,C-0001\n");
  const exportaciones = pedidos.filter((p) => p.url.includes("/exportacion"));
  expect(exportaciones.every((p) => p.clave === "clave-de-prueba")).toBe(true);
  expect(pedidos.every((p) => !p.url.includes("clave-de-prueba"))).toBe(true);
});

test("error al preparar la exportación: mensaje y sin descarga", async () => {
  const cliente = new ClienteDemo(sinEspera);
  cliente.exportar = async () => {
    throw new ErrorApi("red", MENSAJES.red);
  };
  await abrir(() => cliente, true);
  expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo preparar la exportación.");
  expect(screen.getByRole("button", { name: "Descargar archivo CSV" })).toBeDisabled();
  expect(descargas).toEqual([]);
});
