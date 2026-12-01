/**
 * Cómo se lee lo que llega de la API sin suponer que cumple el contrato: no se sustituye
 * lo que falta ni se deja que una búsqueda con resultados se lea como «no hay nada».
 */
import type { ExpedienteSalida, RelacionadaSalida } from "./tipos";

/** Número legible (C-0007), o null si no vino o es null. El id del índice no lo sustituye. */
export function numeroDeCaso(caso: { numero_caso?: string | null }): string | null {
  return caso.numero_caso || null;
}

/** Una relacionada tal como puede llegar: con detalle (contrato) o solo el id (API anterior). */
export interface RelacionadaLeida {
  id: string;
  detalle: RelacionadaSalida | null;
}

export function leerRelacionada(r: unknown): RelacionadaLeida {
  if (typeof r === "string") return { id: r, detalle: null };
  const detalle = r as RelacionadaSalida;
  return { id: detalle.id, detalle };
}

export type SituacionRelacionadas =
  | "fallida"
  | "no_aplicable"
  | "no_ejecutada"
  | "ninguna"
  | "sin_detalle" // la búsqueda encontró alertas, pero la respuesta no trae ninguna
  | "solo_ids" // llegan los ids sin regla, nivel ni hora
  | "con_detalle";

export interface LecturaRelacionadas {
  situacion: SituacionRelacionadas;
  /** Cuántas encontró SARA; null si no se puede saber con lo que llegó. */
  total: number | null;
  mostradas: RelacionadaLeida[];
}

export function leerRelacionadas(caso: ExpedienteSalida): LecturaRelacionadas {
  const estado = caso.pasos.find((p) => p.paso === "P4_alertas_relacionadas")?.estado;
  const mostradas = ((caso.alertas_relacionadas ?? []) as unknown[]).map(leerRelacionada);
  const declarado = (caso as { total_relacionadas?: number }).total_relacionadas ?? 0;
  const total = Math.max(declarado, mostradas.length) || null;
  const como = (situacion: SituacionRelacionadas, n: number | null = total) =>
    ({ situacion, total: n, mostradas });
  if (estado === "fallido") return como("fallida", null);
  if (mostradas.length > 0) {
    return como(mostradas.some((m) => m.detalle) ? "con_detalle" : "solo_ids");
  }
  // El backend solo marca «con resultado» si encontró al menos una.
  if (estado === "con_resultado") return como("sin_detalle");
  if (estado === "no_aplicable") return como("no_aplicable", null);
  if (estado === undefined) return como("no_ejecutada", null);
  return como("ninguna", 0);
}
