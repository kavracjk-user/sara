/**
 * Pruebas de contrato (procedencia de cada fixture en fixtures/README.md):
 *   api-anterior/    respuestas REALES de una API anterior a la fase 4b;
 *   contrato-actual/ generadas por el código actual del backend (no son capturas en vivo).
 */
import { render, screen, within } from "@testing-library/react";
import { revisarExpediente, revisarFilas, revisarLista } from "../api/contrato";
import { CAMPOS, type ExpedienteSalida, type ListaCasos } from "../api/tipos";
import { ClienteDemo } from "../demo/clienteDemo";
import { Evidencias, Relacionadas } from "../pantallas/expediente/Evidencias";
import { fechaUtcSegundos, NO_DISPONIBLE, NO_ENVIADO } from "../pantallas/formato";
import { clienteSimulado, entrar, leerJson, leerTexto } from "./apiSimulada";

const real = () => leerJson<ExpedienteSalida>("api-anterior/caso-real-40112.json");
const listaReal = () => leerJson<ListaCasos>("api-anterior/lista-real.json");
const actual = () => leerJson<ExpedienteSalida>("contrato-actual/expediente.json");
const listaActual = () => leerJson<ListaCasos>("contrato-actual/lista.json");

const seccion = (titulo: RegExp) =>
  screen.getByRole("heading", { level: 2, name: titulo }).closest("section")!;
const filasDe = (titulo: RegExp) => [...seccion(titulo).querySelectorAll("tbody tr")];
const campo = (nombre: string) => screen.getByText(nombre, { selector: "dt" }).nextElementSibling;
const texto = () => document.body.textContent ?? "";

async function abrirExpediente(caso: ExpedienteSalida, lista: ListaCasos, enlace: string) {
  const { cliente } = clienteSimulado({
    "GET /casos": { cuerpo: lista },
    [`GET /casos/${caso.id}`]: { cuerpo: caso },
  });
  const u = await entrar(cliente);
  await u.click(await screen.findByRole("link", { name: enlace }));
  await screen.findByRole("heading", { level: 2, name: /Alertas relacionadas/ });
}

describe("contrato actual", () => {
  test("los fixtures cumplen el contrato: no falta ningún campo", () => {
    expect(revisarExpediente(actual())).toEqual([]);
    expect(revisarLista(listaActual())).toEqual([]);
    expect(revisarFilas(leerJson("contrato-actual/exportacion.json").casos)).toEqual([]);
  });

  test("lista: número C-00xx, regla, nivel y fecha", async () => {
    const lista = listaActual();
    const { cliente } = clienteSimulado({ "GET /casos": { cuerpo: lista } });
    await entrar(cliente);
    for (const c of lista.casos) {
      const fila = (await screen.findByRole("link", { name: c.numero_caso! })).closest("tr")!;
      expect(c.numero_caso).toMatch(/^C-\d{4}$/);
      expect(fila).toHaveTextContent(c.regla_id!);
      expect(fila).toHaveTextContent(`nivel ${c.regla_nivel}`);
      expect(fila).toHaveTextContent(c.t0.slice(0, 16).replace("T", " ") + " UTC");
      expect(fila).not.toHaveTextContent(NO_DISPONIBLE);
    }
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("expediente: número, las dos horas, obtenida_en y relacionadas completas", async () => {
    const caso = actual();
    await abrirExpediente(caso, listaActual(), caso.numero_caso!);
    expect(screen.getByRole("article", { name: `Expediente ${caso.numero_caso}` }))
      .toHaveTextContent(`Expediente N.º ${caso.numero_caso}`);
    expect(campo("Alerta generada")).toHaveTextContent(fechaUtcSegundos(caso.alerta.marca_tiempo));
    expect(campo("Investigada por SARA")).toHaveTextContent(fechaUtcSegundos(caso.t0));
    expect(texto()).not.toContain("Inicio del caso");

    const filas = filasDe(/Evidencias/);
    expect(filas).toHaveLength(caso.evidencia.length);
    filas.forEach((fila, i) => {
      const dato = caso.evidencia[i]!;
      const celdas = fila.querySelectorAll("td");
      expect(celdas[4]).toHaveTextContent(fechaUtcSegundos(dato.obtenida_en));
      expect(celdas[4]!.textContent).toMatch(/UTC$/);
      if (dato.valor !== "dato no disponible") expect(celdas[2]).toHaveTextContent(String(dato.valor));
    });

    const relacionadas = within(seccion(/Alertas relacionadas/)).getAllByRole("listitem");
    expect(relacionadas).toHaveLength(caso.alertas_relacionadas.length);
    relacionadas.forEach((li, i) => {
      const r = caso.alertas_relacionadas[i]!;
      for (const parte of [`Regla ${r.regla_id}`, `nivel ${r.regla_nivel}`, r.regla_descripcion!,
        r.agente_nombre!, fechaUtcSegundos(r.marca_tiempo)]) {
        expect(li).toHaveTextContent(parte);
      }
      expect(li).not.toHaveTextContent(NO_DISPONIBLE);
    });
    expect(texto()).toContain(`${caso.total_relacionadas} alerta(s) relacionada(s)`);

    // Todo lo que la API envió con valor se muestra: ningún «no disponible» ni «no envió».
    const conValor = caso.evidencia.every((e) => e.valor !== "dato no disponible");
    if (conValor) expect(texto()).not.toContain(NO_DISPONIBLE);
    expect(texto()).not.toContain(NO_ENVIADO);
    expect(screen.queryByText(/formato distinto/)).not.toBeInTheDocument();
  });

  test("exportación: números de caso y fechas", async () => {
    const json = leerTexto("contrato-actual/exportacion.json");
    const { cliente } = clienteSimulado({
      "GET /casos": { cuerpo: listaActual() }, // la entrada comprueba la clave con la lista
      "GET /exportacion?formato=json": { cuerpo: null, texto: json },
      "GET /exportacion?formato=csv": { cuerpo: null, texto: leerTexto("contrato-actual/exportacion.csv") },
    });
    await entrar(cliente, "/exportacion");
    const tabla = await screen.findByRole("table");
    for (const f of JSON.parse(json).casos) {
      const fila = within(tabla).getByText(f.numero_caso).closest("tr")!;
      expect(fila).toHaveTextContent(fechaUtcSegundos(f.t0));
      if (f.t1) expect(fila).toHaveTextContent(fechaUtcSegundos(f.t1));
    }
    expect(texto()).not.toContain(NO_DISPONIBLE);
    expect(screen.queryByText(/formato distinto/)).not.toBeInTheDocument();
  });
});

describe("respuestas reales de la API anterior a la fase 4b", () => {
  test("se detecta exactamente lo que no vino", () => {
    expect(revisarLista(listaReal())).toEqual(["casos[].numero_caso"]);
    expect(revisarExpediente(real()).sort()).toEqual([
      "alertas_relacionadas[] con detalle (llegó solo el id)", "evidencia[].obtenida_en",
      "numero_caso", "total_relacionadas",
    ]);
  });

  test("lista: no se inventa un número y lo que sí vino se muestra", async () => {
    const lista = listaReal();
    const { cliente } = clienteSimulado({ "GET /casos": { cuerpo: lista } });
    await entrar(cliente);
    const fila = (await screen.findByRole("link", { name: "Sin número" })).closest("tr")!;
    for (const parte of [`alerta ${lista.casos[0]!.id}`, "40112", "nivel 12", "srv-bd", "Alta",
      "2026-12-01 01:42 UTC"]) {
      expect(fila).toHaveTextContent(parte);
    }
    expect(fila).not.toHaveTextContent(NO_DISPONIBLE);
    expect(screen.getByRole("alert")).toHaveTextContent("casos[].numero_caso");
  });

  test("expediente: el id no pasa por número y nada que vino se da por ausente", async () => {
    const caso = real();
    await abrirExpediente(caso, listaReal(), "Sin número");
    expect(texto()).toContain("Expediente sin número de caso");
    expect(texto()).not.toContain(`Expediente N.º ${caso.id}`);
    expect(campo("Alerta generada")).toHaveTextContent("2026-11-18 04:56:07 UTC");
    expect(campo("Investigada por SARA")).toHaveTextContent("2026-12-01 01:42:35 UTC");
    for (const fila of filasDe(/Evidencias/)) {
      expect(fila.querySelectorAll("td")[4]).toHaveTextContent(NO_ENVIADO);
    }
    const s = seccion(/Alertas relacionadas/);
    expect(within(s).getAllByRole("listitem")).toHaveLength(20);
    expect(s).toHaveTextContent("20 en total.");
    expect(s).toHaveTextContent("solo el id");
    expect(s).toHaveTextContent(String(caso.alertas_relacionadas[0]));
    expect(s).not.toHaveTextContent("Regla —");
    expect(texto()).toContain("20 alerta(s) relacionada(s)");
    expect(texto()).not.toContain(NO_DISPONIBLE);
    expect(screen.getByRole("alert")).toHaveTextContent("docker compose --profile api up -d --build api");
  });
});

describe("409 al registrar una decisión idéntica a la última", () => {
  // Estado y cuerpo tal como los devuelve el backend (fixtures/contrato-actual).
  test("aviso visible junto al botón, sin borrar lo escrito", async () => {
    const conflicto = leerJson<{ estado: number; cuerpo: unknown }>(
      "contrato-actual/decision-409.json");
    expect(conflicto.estado).toBe(409);
    const caso = leerJson<ExpedienteSalida>("contrato-actual/expediente-decidido.json");
    const { cliente, pedidas } = clienteSimulado({
      "GET /casos": { cuerpo: listaActual() },
      [`GET /casos/${caso.id}`]: { cuerpo: caso },
      [`POST /casos/${caso.id}/decision`]: conflicto,
    });
    const u = await entrar(cliente);
    await u.click(await screen.findByRole("link", { name: caso.numero_caso! }));
    const ultima = caso.decisiones[caso.decisiones.length - 1]!;
    const justificacion = await screen.findByLabelText("Justificación (obligatoria)");
    await u.click(screen.getByRole("radio", { name: "Escalar" }));
    await u.selectOptions(screen.getByLabelText("Prioridad considerada por ti"),
      ultima.prioridad_considerada);
    await u.type(justificacion, ultima.justificacion);
    await u.click(screen.getByRole("button", { name: "Revisar y registrar" }));
    await u.click(screen.getByRole("button", { name: "Confirmar y registrar" }));

    const boton = await screen.findByRole("button", { name: "Revisar y registrar" });
    const aviso = await screen.findByRole("alert");
    expect(aviso).toHaveTextContent("Esta decisión es idéntica a la última registrada");
    expect(aviso.nextElementSibling).toBe(boton); // pegado al botón, antes de él
    expect(justificacion).toHaveValue(ultima.justificacion);
    expect(screen.getByRole("radio", { name: "Escalar" })).toBeChecked();
    expect(screen.getByLabelText("Prioridad considerada por ti"))
      .toHaveValue(ultima.prioridad_considerada);
    expect(screen.queryByText("Registrado")).not.toBeInTheDocument();
    expect(pedidas.filter((p) => p.startsWith("POST"))).toHaveLength(1);
  });
});

describe("dato ausente, campo no enviado y valor no reconocido", () => {
  const conHora = (obtenida_en: string | null | undefined) => {
    const caso = actual();
    const dato = { ...caso.evidencia[0]!, obtenida_en: obtenida_en as string | null };
    if (obtenida_en === undefined) delete (dato as Partial<typeof dato>).obtenida_en;
    render(<Evidencias caso={{ ...caso, evidencia: [dato] }} />);
    return document.querySelector('td[data-etiqueta="Obtenida"]');
  };

  test.each([
    [null, NO_DISPONIBLE],
    [undefined, NO_ENVIADO],
    ["ayer por la tarde", "ayer por la tarde"],
  ])("obtenida_en %s se muestra como «%s»", (valor, esperado) => {
    expect(conHora(valor)).toHaveTextContent(esperado);
  });

  // Caso creado con la API anterior y leído con la nueva: no guardaba las relacionadas.
  test("búsqueda con resultado pero sin detalle: no se dice que no hubo relacionadas", () => {
    render(<Relacionadas caso={{ ...actual(), alertas_relacionadas: [], total_relacionadas: 0 }} />);
    const s = seccion(/Alertas relacionadas/);
    expect(s).toHaveTextContent("sí encontró");
    expect(s).not.toHaveTextContent("No se encontraron");
  });

  test("sin resultado de verdad: sí se dice que no se encontraron", () => {
    const caso = leerJson<ExpedienteSalida>("contrato-actual/expediente-sin-relacionadas.json");
    render(<Relacionadas caso={caso} />);
    expect(seccion(/Alertas relacionadas/)).toHaveTextContent("No se encontraron");
  });
});

/** Rutas de claves («evidencia[].dato») con los tipos de valor vistos en cada una. */
function forma(valor: unknown, ruta = "", salida = new Map<string, Set<string>>()) {
  if (Array.isArray(valor)) {
    for (const v of valor) forma(v, ruta + "[]", salida);
  } else if (typeof valor === "object" && valor !== null) {
    for (const [k, v] of Object.entries(valor)) {
      const hijo = ruta ? `${ruta}.${k}` : k;
      if (!salida.has(hijo)) salida.set(hijo, new Set());
      salida.get(hijo)!.add(v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
      forma(v, hijo, salida);
    }
  } else if (ruta.endsWith("[]")) {
    if (!salida.has(ruta)) salida.set(ruta, new Set());
    salida.get(ruta)!.add(typeof valor);
  }
  return salida;
}

const claves = (...valores: unknown[]) => {
  const m = new Map<string, Set<string>>();
  for (const v of valores) forma(v, "", m);
  // Elementos de una lista de textos que en los fixtures viene vacía: no es una clave.
  m.delete("alerta.campos_ausentes[]");
  return m;
};

describe("el adaptador demo emite la misma forma que la API", () => {
  async function demo() {
    const cliente = new ClienteDemo(() => Promise.resolve());
    const lista = await cliente.listarCasos({ tamano: 100 });
    const expedientes = await Promise.all(lista.casos.map((c) => cliente.obtenerCaso(c.id)));
    const exportado = JSON.parse(await (await cliente.exportar("json")).blob.text());
    const csv = await (await cliente.exportar("csv")).blob.text();
    return { lista, expedientes, exportado, csv };
  }

  test("expediente, lista y exportación: mismas claves que el contrato actual", async () => {
    const d = await demo();
    const fixtures = claves(actual(), leerJson("contrato-actual/expediente-sin-relacionadas.json"),
      leerJson("contrato-actual/expediente-decidido.json"));
    const emitido = claves(...d.expedientes);
    expect([...emitido.keys()].sort()).toEqual([...fixtures.keys()].sort());
    expect([...claves(d.lista).keys()].sort()).toEqual([...claves(listaActual()).keys()].sort());
    expect([...claves(d.exportado).keys()].sort())
      .toEqual([...claves(leerJson("contrato-actual/exportacion.json")).keys()].sort());
    expect(d.csv.split("\n")[0]).toBe(leerTexto("contrato-actual/exportacion.csv").split("\n")[0]);
    expect(Object.keys(d.expedientes[0]!).sort())
      .toEqual(Object.keys(CAMPOS.ExpedienteSalida).sort());
  });

  test("frente al ejemplo real: solo sobran los campos de la fase 4b y las decisiones", async () => {
    const d = await demo();
    const emitido = claves(...d.expedientes);
    const delReal = claves(real());
    expect([...delReal.keys()].filter((k) => !emitido.has(k) && k !== "alertas_relacionadas[]"))
      .toEqual([]);
    const sobran = [...emitido.keys()].filter((k) => !delReal.has(k)
      && !k.startsWith("decisiones[].") && !k.startsWith("alertas_relacionadas[]."));
    expect(sobran.sort()).toEqual(["evidencia[].obtenida_en", "numero_caso", "total_relacionadas"]);
    const claveLista = [...claves(d.lista).keys()].filter((k) => !claves(listaReal()).has(k));
    expect(claveLista).toEqual(["casos[].numero_caso"]);
    // Los mismos nombres de dato que la evidencia real de esa regla.
    const caso40112 = d.expedientes.find((e) => e.alerta.regla_id === "40112")!;
    expect(caso40112.evidencia.map((e) => e.dato).sort())
      .toEqual(real().evidencia.map((e) => e.dato).sort());
  });

  test("las horas que pone SARA tienen el formato de la API", async () => {
    const { expedientes } = await demo();
    const FORMATO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}\+00:00$/;
    for (const e of expedientes) {
      for (const hora of [e.t0, ...e.pasos.flatMap((p) => [p.inicio, p.fin]),
        ...e.evidencia.map((x) => x.obtenida_en!), ...e.decisiones.map((x) => x.registrada_en)]) {
        expect(hora).toMatch(FORMATO);
      }
      expect(revisarExpediente(e)).toEqual([]);
    }
  });
});
