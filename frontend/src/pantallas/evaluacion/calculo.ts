/**
 * Evaluación comparativa a partir de un archivo JSON que carga el autor. Se valida en el
 * navegador y no se envía a ningún sitio. No se estima ni se completa nada.
 */
import { PRIORIDADES, type Prioridad } from "../../api/tipos";

export const PARES = 12;
export const TAMANO_MAXIMO = 200_000;

export interface Par {
  caso: string;
  tiempo_manual_min: number;
  tiempo_sara_min: number;
  prioridad_sara: Prioridad;
  prioridad_experto: Prioridad;
}

export type Lectura = { pares: Par[] } | { errores: string[] };

const esPrioridad = (v: unknown): v is Prioridad => (PRIORIDADES as readonly unknown[]).includes(v);
const esTiempo = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

/** Acepta una lista de 12 pares, o un objeto {"pares": [...]}. */
export function leerEvaluacion(texto: string): Lectura {
  if (texto.length > TAMANO_MAXIMO) return { errores: ["El archivo es demasiado grande."] };
  let datos: unknown;
  try {
    datos = JSON.parse(texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto);
  } catch {
    return { errores: ["El archivo no es un JSON válido."] };
  }
  const lista = Array.isArray(datos) ? datos : (datos as { pares?: unknown } | null)?.pares;
  if (!Array.isArray(lista)) {
    return { errores: ["Se esperaba una lista de pares, o un objeto con la lista «pares»."] };
  }
  const errores: string[] = [];
  if (lista.length !== PARES) errores.push(`Debe haber ${PARES} pares y hay ${lista.length}.`);
  const vistos = new Set<string>();
  lista.forEach((fila: unknown, i) => {
    const f = (typeof fila === "object" && fila !== null ? fila : {}) as Record<string, unknown>;
    const donde = `Par ${i + 1}`;
    if (typeof f.caso !== "string" || !f.caso.trim()) errores.push(`${donde}: falta «caso».`);
    else if (vistos.has(f.caso)) errores.push(`${donde}: el caso «${f.caso}» está repetido.`);
    else vistos.add(f.caso);
    for (const campo of ["tiempo_manual_min", "tiempo_sara_min"]) {
      if (!esTiempo(f[campo])) errores.push(`${donde}: «${campo}» debe ser un número mayor que 0.`);
    }
    for (const campo of ["prioridad_sara", "prioridad_experto"]) {
      if (!esPrioridad(f[campo])) {
        errores.push(`${donde}: «${campo}» debe ser ${PRIORIDADES.join(", ")}.`);
      }
    }
  });
  return errores.length ? { errores: errores.slice(0, 12) } : { pares: lista as Par[] };
}

export function resultados(pares: readonly Par[]) {
  const media = (f: (p: Par) => number) => pares.reduce((a, p) => a + f(p), 0) / pares.length;
  const manual = media((p) => p.tiempo_manual_min);
  const sara = media((p) => p.tiempo_sara_min);
  return {
    mediaManual: manual,
    mediaSara: sara,
    /** Reducción de la media. Negativa si con SARA se tardó más. */
    reduccion: ((manual - sara) / manual) * 100,
    coincidencias: pares.filter((p) => p.prioridad_sara === p.prioridad_experto).length,
    total: pares.length,
  };
}
