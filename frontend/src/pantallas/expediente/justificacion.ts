/**
 * Alto del campo de justificación: de 6 a 12 líneas; a partir de ahí, scroll interno.
 * Las medidas coinciden con «.decision textarea» en expediente.css (una prueba lo mira).
 */
export const LINEA_PX = 21;
const RELLENO_PX = 12; // 6 arriba y 6 abajo
const BORDES_PX = 3; // 1 arriba y 2 abajo
export const ALTO_MIN_PX = 6 * LINEA_PX + RELLENO_PX + BORDES_PX;
export const ALTO_MAX_PX = 12 * LINEA_PX + RELLENO_PX + BORDES_PX;

/** «scrollHeight» incluye el relleno, pero no los bordes. `escala` = tamaño raíz / 16:
 * las medidas del CSS están en rem y crecen con la tipografía fluida. */
export function altoJustificacion(scrollHeight: number, escala = 1): number {
  return Math.min(Math.max(scrollHeight + BORDES_PX, ALTO_MIN_PX * escala), ALTO_MAX_PX * escala);
}
