import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../App";
import { ErrorApi } from "../api/errores";
import { ClienteDemo, ETIQUETA_DEMO } from "./clienteDemo";

const sinEspera = () => Promise.resolve();

async function errorDe(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorApi) return e;
  }
  throw new Error("se esperaba un ErrorApi");
}

test("el banner de datos ficticios está siempre visible en demo, antes y después de entrar", async () => {
  render(<App modoDemo />);
  expect(screen.getByRole("status")).toHaveTextContent(ETIQUETA_DEMO);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-demo");
  await u.click(screen.getByRole("button", { name: "Entrar" })); // sin clave: demo la acepta
  expect(await screen.findByText(/Analista: analista-demo/)).toBeInTheDocument();
  expect(screen.getAllByRole("status")[0]).toHaveTextContent(ETIQUETA_DEMO);
});

test("sin modo demo no hay banner", () => {
  render(<App modoDemo={false} />);
  expect(screen.queryByText(ETIQUETA_DEMO)).not.toBeInTheDocument();
});

test("los datos de demo cubren todas las situaciones pedidas", async () => {
  const demo = new ClienteDemo(sinEspera);
  const lista = await demo.listarCasos({ tamano: 100 });
  expect(lista.total).toBe(8);
  const expedientes = await Promise.all(lista.casos.map((c) => demo.obtenerCaso(c.id)));
  const prioridades = new Set(expedientes.map((e) => e.prioridad?.nivel));
  expect(prioridades).toEqual(new Set(["Alta", "Media", "Baja", "Información insuficiente"]));
  const niveles = new Set(expedientes.map((e) => e.prioridad?.nivel_alerta).filter(Boolean));
  expect(niveles).toEqual(new Set(["Alto", "Medio", "Bajo"]));
  expect(expedientes.some((e) => e.prioridad?.corroborada && e.prioridad.nivel === "Alta"
    && e.prioridad.motivos.some((m) => m.includes("sube de Media a Alta")))).toBe(true);
  const del099 = expedientes.find((e) => e.alerta.agente_id === "099");
  expect(del099?.prioridad?.nivel).toBe("Información insuficiente");
  expect(del099?.prioridad?.importancia).toBe("No catalogado");
  const estados = new Set(expedientes.flatMap((e) => e.pasos.map((p) => p.estado)));
  expect(estados).toEqual(new Set(["con_resultado", "sin_resultado", "fallido", "no_aplicable"]));
  const decisiones = new Set(lista.casos.map((c) => c.decision ?? "pendiente"));
  expect(decisiones).toEqual(new Set(["pendiente", "escalar", "descartar", "solicitar_mas_informacion"]));
});

test("los datos de demo son ficticios: IPs de documentación o del laboratorio", async () => {
  const demo = new ClienteDemo(sinEspera);
  const lista = await demo.listarCasos({ tamano: 100 });
  for (const c of lista.casos) {
    const e = await demo.obtenerCaso(c.id);
    if (e.alerta.ip_origen) {
      expect(e.alerta.ip_origen).toMatch(/^(192\.0\.2|198\.51\.100|203\.0\.113|10\.10\.0)\./);
    }
  }
});

test("investigar en demo: crea, 409 con caso existente, 504 y 404", async () => {
  const demo = new ClienteDemo(sinEspera);
  const nuevo = await demo.investigar("DEMO-NUEVA-1");
  expect(nuevo.numero_caso).toBe("C-0009");
  expect((await errorDe(demo.investigar("DEMO-NUEVA-1"))).tipo).toBe("caso_existente");
  expect((await errorDe(demo.investigar("DEMO-LENTA"))).tipo).toBe("tiempo_agotado");
  expect((await errorDe(demo.investigar("otraCualquiera"))).tipo).toBe("no_encontrado");
});

test("exportación de demo: t0 y t1 con el mismo formato que la API, en CSV y JSON", async () => {
  const demo = new ClienteDemo(sinEspera);
  await demo.decidir("demo-0001", { decision: "escalar", prioridad_considerada: "Alta",
    justificacion: "Decisión ficticia con hora real.", analista: "analista-demo" });
  await demo.investigar("DEMO-NUEVA-1");
  const formato = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}\+00:00$/;
  const json = JSON.parse(await (await demo.exportar("json")).blob.text()) as {
    casos: { t0: string; t1: string | null }[] };
  const fechas = json.casos.flatMap((c) => [c.t0, ...(c.t1 ? [c.t1] : [])]);
  expect(fechas.length).toBeGreaterThan(9);
  for (const f of fechas) expect(f).toMatch(formato);
  const lineas = (await (await demo.exportar("csv")).blob.text()).trim().split("\n");
  for (const l of lineas.slice(1)) {
    const [, , , , t0, t1] = l.split(",");
    expect(t0).toMatch(formato);
    if (t1) expect(t1).toMatch(formato);
  }
});

