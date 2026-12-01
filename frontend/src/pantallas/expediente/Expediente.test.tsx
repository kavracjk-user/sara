import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { App } from "../../App";
import type { ClienteSara } from "../../api/cliente";
import { ErrorApi, MENSAJES } from "../../api/errores";
import type { SolicitudDecision } from "../../api/tipos";
import { ClienteDemo } from "../../demo/clienteDemo";
import { COLUMNAS_MATRIZ, FILAS_MATRIZ, MATRIZ } from "./modelo";

const sinEspera = () => Promise.resolve();

/** Entra y abre un expediente navegando por la lista, como el analista. */
async function abrir(numero: string, cliente: ClienteSara = new ClienteDemo(sinEspera)) {
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo={false} crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.type(screen.getByLabelText("Clave de API"), "clave-de-prueba");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await u.click(await screen.findByRole("link", { name: numero }));
  await screen.findByRole("article", { name: `Expediente ${numero}` });
  return u;
}

const seccion = (titulo: RegExp) =>
  screen.getByRole("heading", { level: 2, name: titulo }).closest("section")!;
const fichas = () => [...document.querySelectorAll<HTMLElement>(".ficha")];

test("encabezado, alerta original, criticidad y un único sello", async () => {
  await abrir("C-0001");
  expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("brute force");
  expect(screen.getByText("Criticidad del activo").nextElementSibling).toHaveTextContent("Alta");
  expect(within(seccion(/Alerta original/)).getByText("203.0.113.10")).toBeInTheDocument();
  expect(document.querySelectorAll(".sello--alta")).toHaveLength(1);
});

test("motivos enumerados y subida por alertas relacionadas", async () => {
  await abrir("C-0001");
  const s = seccion(/Prioridad sugerida/);
  const motivos = within(s).getAllByRole("listitem").map((li) => li.textContent);
  expect(motivos).toContain("Importancia del activo: Alta.");
  expect(motivos).toContain("3 alerta(s) relacionada(s) corroboran la actividad: sube de Media a Alta.");
  expect(s).toHaveTextContent("subieron la sugerencia un nivel: de Media a Alta");
  expect(s.querySelector(".expediente__celda--caso")).toHaveTextContent("Media");
});

test("los cuatro estados de paso se muestran distintos y ninguno se oculta", async () => {
  await abrir("C-0007"); // con_resultado, fallido, no_aplicable y sin_resultado
  const estados = fichas().map((f) => f.dataset.estado);
  expect(estados).toEqual(["con_resultado", "con_resultado", "fallido", "no_aplicable",
    "con_resultado", "sin_resultado"]);
  const de = (estado: string) => fichas().find((f) => f.dataset.estado === estado)!;
  for (const [estado, texto, explicacion] of [
    ["fallido", "Fallido", "falta este contexto"],
    ["sin_resultado", "Sin resultado", "no encontró nada"],
    ["no_aplicable", "No aplicable", "no tiene el dato"],
  ] as const) {
    expect(de(estado)).toHaveClass(`ficha--${estado}`);
    expect(de(estado)).toHaveTextContent(texto);
    expect(de(estado)).toHaveTextContent(explicacion);
  }
  expect(de("fallido")).toHaveTextContent("Campos obligatorios ausentes: archivo_hash");
});

test("evidencia con origen y hora; un dato ausente se dice, no se rellena", async () => {
  await abrir("C-0007");
  const s = seccion(/Evidencias/);
  const filaHash = within(s).getByText("Hash del archivo").closest("tr")!;
  expect(filaHash).toHaveTextContent("Dato no disponible");
  expect(filaHash).toHaveTextContent("la alerta no lo trae");
  expect(filaHash).toHaveTextContent("2026-11-23 07:50:01 UTC");
});

test("Información insuficiente: dice qué dato faltó y nunca muestra Baja como prioridad", async () => {
  await abrir("C-0005"); // agente 099
  const s = seccion(/Prioridad sugerida/);
  expect(within(s).getByRole("heading", { name: "Qué dato faltó" })).toBeInTheDocument();
  expect(s).toHaveTextContent("el agente 099 no figura en el catálogo local");
  const encabezado = document.querySelector(".expediente__sello")!;
  expect(encabezado).toHaveTextContent("Información insuficiente");
  expect(encabezado).not.toHaveTextContent("Baja");
  expect(document.querySelector(".sello--baja")).toBeNull();
});

test("regla no catalogada: falta el tipo de alerta", async () => {
  await abrir("C-0008");
  expect(seccion(/Prioridad sugerida/)).toHaveTextContent("la regla 99999 no está catalogada");
});

test("catálogo fallido: no se afirma que el activo no esté catalogado", async () => {
  const base = new ClienteDemo(sinEspera);
  const original = base.obtenerCaso.bind(base);
  base.obtenerCaso = async (id) => {
    const e = await original(id);
    e.pasos = e.pasos.map((p) => p.paso === "P4_catalogo_activos"
      ? { ...p, estado: "fallido", error: "ConnectionError" } : p);
    return e;
  };
  await abrir("C-0005", base);
  const s = seccion(/Prioridad sugerida/);
  expect(s).toHaveTextContent("la consulta al catálogo falló; no se sabe si el activo está catalogado");
  expect(s).toHaveTextContent("léelo como «no se pudo consultar»");
});

test("relacionadas: si la búsqueda falló no se dice que no hay", async () => {
  await abrir("C-0006");
  const s = seccion(/Alertas relacionadas/);
  expect(s).toHaveTextContent("La búsqueda falló: no se sabe si hay alertas relacionadas");
  expect(s).not.toHaveTextContent("No se encontraron");
});

test("la matriz dibujada es la de backend/sara/dominio/priority.py", () => {
  const ruta = join(__dirname, "..", "..", "..", "..", "backend", "sara", "dominio", "priority.py");
  const py = readFileSync(ruta, "utf-8");
  const bloque = py.slice(py.indexOf("MATRIZ: dict"), py.indexOf("_SUBE ="));
  const valor: Record<string, string> = { ALTA: "Alta", MEDIA: "Media", BAJA: "Baja",
    INSUFICIENTE: "Insuf." };
  const clave = ["ALTA", "MEDIA", "BAJA", "NO_CATALOGADO"];
  expect(COLUMNAS_MATRIZ).toHaveLength(clave.length);
  for (const fila of FILAS_MATRIZ) {
    const trozo = new RegExp(`NivelAlerta\\.${fila.toUpperCase()}: \\{([\\s\\S]*?)\\}`).exec(bloque)![1]!;
    const esperado = clave.map((c) =>
      valor[new RegExp(`Importancia\\.${c}: Nivel\\.(\\w+)`).exec(trozo)![1]!]);
    expect(MATRIZ[fila], fila).toEqual(esperado);
  }
});

test("expediente inexistente: estado diseñado", async () => {
  const cliente = new ClienteDemo(sinEspera);
  cliente.obtenerCaso = async () => {
    throw new ErrorApi("no_encontrado", "No existe un caso con ese id.", 404);
  };
  window.history.pushState({}, "", "/casos/no-existe");
  render(<App modoDemo crearCliente={() => cliente} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("No existe un expediente con ese id.");
});

// ---------- decisión ----------
const JUSTIFICACION = "Fallos repetidos desde una IP externa de documentación.";

function espiar(demo = new ClienteDemo(sinEspera)) {
  const envios: SolicitudDecision[] = [];
  const original = demo.decidir.bind(demo);
  demo.decidir = async (id, s) => {
    envios.push(s);
    return original(id, s);
  };
  return { demo, envios };
}

async function llenar(u: ReturnType<typeof userEvent.setup>, opciones: {
  decision?: string; prioridad?: string; texto?: string;
}) {
  if (opciones.decision) await u.click(screen.getByRole("radio", { name: opciones.decision }));
  if (opciones.prioridad) {
    await u.selectOptions(screen.getByLabelText("Prioridad considerada por ti"), opciones.prioridad);
  }
  const campo = screen.getByLabelText("Justificación (obligatoria)");
  await u.clear(campo);
  if (opciones.texto) await u.type(campo, opciones.texto);
  await u.click(screen.getByRole("button", { name: "Revisar y registrar" }));
}

test("nada viene preseleccionado, tampoco la prioridad de SARA", async () => {
  await abrir("C-0001");
  for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  expect(screen.getByLabelText("Prioridad considerada por ti")).toHaveValue("");
});

test("validaciones: decisión, prioridad y justificación mínima; no se envía nada", async () => {
  const { demo, envios } = espiar();
  const u = await abrir("C-0001", demo);
  await llenar(u, {});
  expect(screen.getByText("Elige una decisión")).toBeInTheDocument();
  expect(screen.getByText("Elige una prioridad")).toBeInTheDocument();
  expect(screen.getByText("La justificación debe tener al menos 20 caracteres")).toBeInTheDocument();
  await llenar(u, { decision: "Escalar", prioridad: "Alta", texto: "   corta   " });
  expect(screen.getByText(/al menos 20 caracteres/)).toBeInTheDocument();
  expect(screen.queryByText("¿Registrar esta decisión?")).not.toBeInTheDocument();
  expect(envios).toEqual([]);
});

test("pide confirmación, envía con el analista de la sesión y muestra el historial", async () => {
  const { demo, envios } = espiar();
  const u = await abrir("C-0001", demo);
  expect(seccion(/Historial/)).toHaveTextContent("Sin decisiones todavía.");
  await llenar(u, { decision: "Escalar", prioridad: "Alta", texto: JUSTIFICACION });
  expect(screen.getByRole("heading", { name: "¿Registrar esta decisión?" })).toHaveFocus();
  expect(envios).toEqual([]);                                   // aún no se envió
  await u.click(screen.getByRole("button", { name: "Volver a editar" }));
  expect(envios).toEqual([]);
  await u.click(screen.getByRole("button", { name: "Revisar y registrar" }));
  await u.click(screen.getByRole("button", { name: "Confirmar y registrar" }));
  expect(await screen.findByText("Registrado")).toBeInTheDocument();
  expect(envios).toEqual([{ decision: "escalar", prioridad_considerada: "Alta",
    justificacion: JUSTIFICACION, analista: "analista-01" }]);
  const h = seccion(/Historial/);
  expect(h).toHaveTextContent("primera (t1)");
  expect(h).toHaveTextContent("analista-01");
  expect(h).toHaveTextContent(JUSTIFICACION);
  expect(screen.getByText(/Caso C-0001 · con decisión/)).toBeInTheDocument();
  for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
});

test("historial cronológico y 409 por decisión idéntica a la última", async () => {
  const u = await abrir("C-0001");
  const registrar = async (decision: string, prioridad: string) => {
    await llenar(u, { decision, prioridad, texto: JUSTIFICACION });
    await u.click(screen.getByRole("button", { name: "Confirmar y registrar" }));
  };
  await registrar("Escalar", "Alta");
  await screen.findByText("Registrado");
  await registrar("Descartar", "Baja");
  await waitFor(() => expect(within(seccion(/Historial/)).getAllByRole("listitem")).toHaveLength(2));
  const filas = within(seccion(/Historial/)).getAllByRole("listitem");
  expect(filas[0]).toHaveTextContent("Escalar");
  expect(filas[1]).toHaveTextContent("Descartar");

  await registrar("Descartar", "Baja");                          // idéntica a la última
  expect(await screen.findByText(/Ya registraste esta misma decisión/)).toBeInTheDocument();
  expect(within(seccion(/Historial/)).getAllByRole("listitem")).toHaveLength(2);
  expect(screen.queryByText("Registrado")).not.toBeInTheDocument();
});

test("error de red al registrar: no se da por hecho ni por perdido", async () => {
  const demo = new ClienteDemo(sinEspera);
  demo.decidir = async () => {
    throw new ErrorApi("red", MENSAJES.red);
  };
  const u = await abrir("C-0001", demo);
  await llenar(u, { decision: "Escalar", prioridad: "Alta", texto: JUSTIFICACION });
  await u.click(screen.getByRole("button", { name: "Confirmar y registrar" }));
  expect(await screen.findByText(/no se sabe si la decisión quedó registrada/)).toBeInTheDocument();
  expect(screen.getByLabelText("Justificación (obligatoria)")).toHaveValue(JUSTIFICACION);
});

test("el expediente no usa palabras de veredicto", async () => {
  await abrir("C-0002");
  const texto = document.body.textContent?.toLowerCase() ?? "";
  for (const palabra of ["veredicto", "resultado final", "dictamen"]) expect(texto).not.toContain(palabra);
});

test("«En palabras simples» bajo el título solo en reglas catalogadas", async () => {
  await abrir("C-0001");
  expect(screen.getByText("En palabras simples:").parentElement).toHaveTextContent(
    "Muchos intentos fallidos de entrar por SSH");
});

test("regla no catalogada: sin explicación inventada", async () => {
  await abrir("C-0008");
  expect(screen.queryByText("En palabras simples:")).not.toBeInTheDocument();
});

test("panel lateral con resumen y decisión, enlace de salto y un solo sello rojo", async () => {
  const u = await abrir("C-0001");
  const panel = screen.getByRole("complementary", { name: "Resumen y decisión" });
  expect(panel).toHaveTextContent("Sugerencia de SARA");
  expect(panel).toHaveTextContent("Pendiente de decisión");
  expect(within(panel).getByRole("button", { name: "Revisar y registrar" })).toBeInTheDocument();
  expect(within(panel).getByRole("heading", { name: "Historial de decisiones" })).toBeInTheDocument();
  expect(document.querySelectorAll(".sello--alta")).toHaveLength(1);
  await u.click(screen.getByRole("link", { name: "Ir al resumen y la decisión" }));
  expect(panel).toHaveFocus();
  expect(window.location.pathname).toBe("/casos/demo-0001");
});

test("ruta del caso: alerta, 5 diligencias con su estado, prioridad y decisión", async () => {
  await abrir("C-0007");
  const ruta = screen.getByRole("navigation", { name: "Ruta del caso" });
  const d = [...ruta.querySelectorAll(".ruta__d")];
  expect(d).toHaveLength(5);
  expect(d.map((x) => x.className.split("--")[1])).toEqual(
    ["con_resultado", "con_resultado", "no_aplicable", "con_resultado", "sin_resultado"]);
  expect(ruta).toHaveTextContent("la validación de campos: fallido");
  expect(ruta).toHaveTextContent("regla 553");
  expect(ruta).toHaveTextContent("Prioridad sugeridaMedia");
  expect(ruta).toHaveTextContent("Decisión del analistaPendiente");
});

test("la ruta del caso marca la decisión hecha", async () => {
  await abrir("C-0002");
  expect(screen.getByRole("navigation", { name: "Ruta del caso" }))
    .toHaveTextContent("Hecha: Escalar");
});

test("Imprimir expediente: llama a window.print y prepara aviso y cabecera de papel", async () => {
  const imprimir = vi.spyOn(window, "print").mockImplementation(() => undefined);
  window.history.pushState({}, "", "/casos");
  render(<App modoDemo crearCliente={() => new ClienteDemo(sinEspera)} />);
  const u = userEvent.setup();
  await u.type(screen.getByLabelText("Seudónimo de analista"), "analista-01");
  await u.click(screen.getByRole("button", { name: "Entrar" }));
  await u.click(await screen.findByRole("link", { name: "C-0002" }));
  await screen.findByRole("article");
  await u.click(screen.getByRole("button", { name: "Imprimir expediente" }));
  expect(imprimir).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Imprimir expediente" })).toHaveClass("no-imprimir");
  // El navegador avisa antes de imprimir: ahí se monta la versión de papel.
  act(() => {
    window.dispatchEvent(new Event("beforeprint"));
  });
  expect(document.querySelector(".impresion__aviso")).toHaveTextContent("DATOS FICTICIOS");
  expect(document.querySelector(".papel")).toHaveClass("solo-impresion");
  act(() => {
    window.dispatchEvent(new Event("afterprint"));
  });
  // El formulario queda dentro de .decision (oculto al imprimir); el historial, fuera.
  const formulario = screen.getByRole("button", { name: "Revisar y registrar" });
  expect(formulario.closest(".decision")).not.toBeNull();
  expect(seccion(/Historial/).closest(".decision")).toBeNull();
  imprimir.mockRestore();
});

