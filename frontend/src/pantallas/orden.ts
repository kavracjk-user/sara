/** Contadores y orden de la lista, calculados solo con los casos cargados. */
import type { ResumenCaso } from "../api/tipos";

export type Orden = "revision" | "recientes" | "antiguos" | "numero";

export const ORDENES: { valor: Orden; texto: string }[] = [
  { valor: "revision", texto: "Pendientes y prioridad" },
  { valor: "recientes", texto: "Más recientes primero" },
  { valor: "antiguos", texto: "Más antiguos primero" },
  { valor: "numero", texto: "Número de caso" },
];

const RANGO: Record<string, number> = {
  Alta: 0, Media: 1, Baja: 2, "Información insuficiente": 3,
};

const rango = (p: string | null) => RANGO[p ?? ""] ?? 4;
const momento = (c: ResumenCaso) => Date.parse(c.t0) || 0;

export function ordenar(casos: readonly ResumenCaso[], orden: Orden): ResumenCaso[] {
  const recientes = (a: ResumenCaso, b: ResumenCaso) => momento(b) - momento(a);
  const comparar: Record<Orden, (a: ResumenCaso, b: ResumenCaso) => number> = {
    // Pendientes primero; luego Alta, Media, Baja, Información insuficiente; luego fecha.
    revision: (a, b) => Number(a.tiene_decision) - Number(b.tiene_decision)
      || rango(a.prioridad_sugerida) - rango(b.prioridad_sugerida)
      || recientes(a, b),
    recientes,
    antiguos: (a, b) => momento(a) - momento(b),
    numero: (a, b) => (a.numero_caso ?? "").localeCompare(b.numero_caso ?? "", "es", { numeric: true }),
  };
  return [...casos].sort(comparar[orden]);
}

export function contar(casos: readonly ResumenCaso[]) {
  const pendientes = casos.filter((c) => !c.tiene_decision);
  return {
    pendientes: pendientes.length,
    altaPendientes: pendientes.filter((c) => c.prioridad_sugerida === "Alta").length,
    conDecision: casos.length - pendientes.length,
  };
}
