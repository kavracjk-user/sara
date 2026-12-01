/**
 * VALORES DE EJEMPLO, solo para la demostración. No son mediciones ni resultados del
 * piloto: sirven para ver cómo queda la pantalla. Incluyen pares en que SARA «tarda» más
 * y prioridades que no coinciden, para que nadie los lea como un resultado.
 */
import type { Par } from "../pantallas/evaluacion/calculo";

const N = "Información insuficiente";
const filas: [number, number, Par["prioridad_sara"], Par["prioridad_experto"]][] = [
  [10, 6, "Alta", "Alta"], [8, 9, "Media", "Baja"], [12, 7, "Alta", "Media"], [6, 6, "Baja", "Baja"],
  [9, 5, "Media", "Media"], [7, 8, N, "Media"], [11, 8, "Alta", "Alta"], [5, 4, "Baja", "Media"],
  [10, 10, "Media", "Media"], [8, 5, N, N], [9, 11, "Media", "Alta"], [6, 4, "Baja", "Baja"],
];

export const EVALUACION_EJEMPLO: Par[] = filas.map(([manual, sara, ps, pe], i) => ({
  caso: `EJEMPLO-${String(i + 1).padStart(2, "0")}`,
  tiempo_manual_min: manual,
  tiempo_sara_min: sara,
  prioridad_sara: ps,
  prioridad_experto: pe,
}));
