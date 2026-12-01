/**
 * Comprueba qué campos del contrato NO vinieron en una respuesta. Un campo presente con
 * null es un dato ausente y no cuenta aquí: solo cuenta la clave que no llegó.
 */
import { CAMPOS, type ExpedienteSalida, type FilaExportacion, type ListaCasos } from "./tipos";

type Esquema = keyof typeof CAMPOS;

function revisar(faltan: Set<string>, esquema: Esquema, objeto: unknown, prefijo = ""): void {
  if (typeof objeto !== "object" || objeto === null) return;
  for (const campo of Object.keys(CAMPOS[esquema])) {
    if (!(campo in objeto)) faltan.add(prefijo + campo);
  }
}

function revisarTodos(faltan: Set<string>, esquema: Esquema, lista: unknown, prefijo: string): void {
  if (Array.isArray(lista)) for (const item of lista) revisar(faltan, esquema, item, prefijo);
}

export function revisarExpediente(e: ExpedienteSalida): string[] {
  const faltan = new Set<string>();
  revisar(faltan, "ExpedienteSalida", e);
  revisar(faltan, "Alerta", e.alerta, "alerta.");
  revisarTodos(faltan, "DatoEvidencia", e.evidencia, "evidencia[].");
  revisarTodos(faltan, "IndicadorSalida", e.indicadores, "indicadores[].");
  revisarTodos(faltan, "PasoSalida", e.pasos, "pasos[].");
  revisar(faltan, "PrioridadSalida", e.prioridad, "prioridad.");
  revisarTodos(faltan, "DecisionSalida", e.decisiones, "decisiones[].");
  const relacionadas = (e.alertas_relacionadas ?? []) as unknown[];
  if (relacionadas.some((r) => typeof r === "string")) {
    faltan.add("alertas_relacionadas[] con detalle (llegó solo el id)");
  } else {
    revisarTodos(faltan, "RelacionadaSalida", relacionadas, "alertas_relacionadas[].");
  }
  return [...faltan];
}

export function revisarLista(lista: ListaCasos): string[] {
  const faltan = new Set<string>();
  revisar(faltan, "ListaCasos", lista);
  revisarTodos(faltan, "ResumenCaso", lista.casos, "casos[].");
  return [...faltan];
}

export function revisarFilas(filas: FilaExportacion[]): string[] {
  const faltan = new Set<string>();
  revisarTodos(faltan, "FilaExportacion", filas, "casos[].");
  return [...faltan];
}
