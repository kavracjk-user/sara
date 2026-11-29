import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ClienteHttp } from "./cliente";
import { ErrorApi } from "./errores";
import { CAMPOS } from "./tipos";

const CLAVE = "clave-de-prueba-inventada";

function respuesta(estado: number, cuerpo: unknown, cabeceras: Record<string, string> = {}) {
  return new Response(typeof cuerpo === "string" ? cuerpo : JSON.stringify(cuerpo), {
    status: estado,
    headers: { "Content-Type": "application/json", ...cabeceras },
  });
}

function falso(estado: number, cuerpo: unknown = {}, cabeceras: Record<string, string> = {}) {
  const llamadas: { url: string; init: RequestInit | undefined }[] = [];
  const fetcher = (async (url: string, init?: RequestInit) => {
    llamadas.push({ url, init });
    return respuesta(estado, cuerpo, cabeceras);
  }) as unknown as typeof fetch;
  return { cliente: new ClienteHttp("http://api.test/", CLAVE, fetcher), llamadas };
}

async function errorDe(p: Promise<unknown>): Promise<ErrorApi> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorApi) return e;
    throw e;
  }
  throw new Error("se esperaba un error");
}

test("envía la clave solo en la cabecera X-API-Key, nunca en la URL", async () => {
  const { cliente, llamadas } = falso(200, { pagina: 1, tamano: 20, total: 0, casos: [] });
  await cliente.listarCasos({ prioridad: "Información insuficiente", con_decision: false });
  const { url, init } = llamadas[0]!;
  expect(url).toBe(
    "http://api.test/casos?prioridad=Informaci%C3%B3n+insuficiente&con_decision=false");
  expect(url).not.toContain(CLAVE);
  expect((init?.headers as Record<string, string>)["X-API-Key"]).toBe(CLAVE);
});

test("401: tipo no_autorizado con mensaje propio que no menciona la clave", async () => {
  const { cliente } = falso(401, { error: { codigo: "no_autorizado", mensaje: "x " + CLAVE } });
  const e = await errorDe(cliente.salud());
  expect(e.tipo).toBe("no_autorizado");
  expect(e.estado).toBe(401);
  expect(e.message).not.toContain(CLAVE);
});

test("404 al pedir un caso", async () => {
  const { cliente } = falso(404, { error: { codigo: "no_encontrado",
    mensaje: "No existe un caso con ese id." } });
  const e = await errorDe(cliente.obtenerCaso("noExiste"));
  expect(e.tipo).toBe("no_encontrado");
  expect(e.message).toBe("No existe un caso con ese id.");
});

test("409 al investigar = caso existente; 409 al decidir = decisión repetida", async () => {
  const a = falso(409, { error: { codigo: "conflicto", mensaje: "Ya existe un caso para esa alerta." } });
  expect((await errorDe(a.cliente.investigar("abc"))).tipo).toBe("caso_existente");
  const b = falso(409, { error: { codigo: "conflicto",
    mensaje: "La decisión es idéntica a la última registrada." } });
  const e = await errorDe(b.cliente.decidir("abc", { decision: "escalar", justificacion: "x",
    prioridad_considerada: "Alta", analista: "analista-01" }));
  expect(e.tipo).toBe("decision_repetida");
});

test("504 de la investigación", async () => {
  const { cliente } = falso(504, { error: { codigo: "tiempo_agotado",
    mensaje: "La investigación superó el tiempo máximo. No se creó el caso." } });
  const e = await errorDe(cliente.investigar("abc"));
  expect(e.tipo).toBe("tiempo_agotado");
  expect(e.message).toContain("No se creó el caso");
});

test("error de red", async () => {
  const fetcher = (async () => {
    throw new TypeError("Failed to fetch");
  }) as unknown as typeof fetch;
  const e = await errorDe(new ClienteHttp("http://api.test", CLAVE, fetcher).salud());
  expect(e.tipo).toBe("red");
  expect(e.estado).toBeNull();
});

test("cuerpo de error no JSON usa el mensaje por defecto", async () => {
  const { cliente } = falso(500, "<html>error</html>");
  const e = await errorDe(cliente.salud());
  expect(e.tipo).toBe("error_interno");
  expect(e.message).not.toContain("<html>");
});

test("id con formato inválido se rechaza sin llamar a la API", async () => {
  const { cliente, llamadas } = falso(200, {});
  const e = await errorDe(cliente.obtenerCaso("../etc"));
  expect(e.tipo).toBe("datos_invalidos");
  expect(llamadas).toHaveLength(0);
});

test("exportar devuelve un blob con la clave en la cabecera, no un enlace", async () => {
  const { cliente, llamadas } = falso(200, "id,numero_caso\n", {
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": 'attachment; filename="sara_exportacion.csv"',
  });
  const archivo = await cliente.exportar("csv");
  expect(archivo.nombre).toBe("sara_exportacion.csv");
  expect(await archivo.blob.text()).toBe("id,numero_caso\n");
  expect(llamadas[0]!.url).toBe("http://api.test/exportacion?formato=csv");
  expect((llamadas[0]!.init?.headers as Record<string, string>)["X-API-Key"]).toBe(CLAVE);
});

test("los tipos coinciden campo a campo con docs/api/openapi.json", () => {
  const ruta = join(__dirname, "..", "..", "..", "docs", "api", "openapi.json");
  const esquemas = JSON.parse(readFileSync(ruta, "utf-8")).components.schemas as Record<
    string, { properties: Record<string, unknown> }>;
  for (const [nombre, campos] of Object.entries(CAMPOS)) {
    expect(Object.keys(campos).sort(), nombre).toEqual(
      Object.keys(esquemas[nombre]!.properties).sort());
  }
});
