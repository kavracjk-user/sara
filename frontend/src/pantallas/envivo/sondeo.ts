/**
 * Sondeo del modo «En vivo»: una consulta cada N segundos, en cadena (nunca dos a la
 * vez), solo con la pestaña visible. Ante errores espera cada vez más, hasta un tope.
 * Usa el contrato de siempre: no hay rutas nuevas.
 */
import { useEffect, useRef } from "react";

export const INTERVALOS_S = [2, 3, 5, 10] as const;
export const INTERVALO_POR_DEFECTO_S = 3;
export const INTERVALO_MINIMO_S = 2;
export const ESPERA_MAXIMA_MS = 60_000;

export function limitarIntervalo(segundos: number): number {
  return Number.isFinite(segundos)
    ? Math.max(INTERVALO_MINIMO_S, segundos) : INTERVALO_POR_DEFECTO_S;
}

/** Tras `fallos` errores seguidos: 2×, 4×, 8×… el intervalo, sin pasar de 60 s. */
export function esperaTrasFallos(intervaloMs: number, fallos: number): number {
  return Math.min(intervaloMs * 2 ** fallos, ESPERA_MAXIMA_MS);
}

export function useSondeo({ activo, intervaloS, consultar, alExito, alFallar }: {
  activo: boolean;
  intervaloS: number;
  consultar: () => Promise<void>;
  alExito: () => void;
  alFallar: (error: unknown, esperaMs: number) => void;
}): void {
  const funciones = useRef({ consultar, alExito, alFallar });
  useEffect(() => {
    funciones.current = { consultar, alExito, alFallar };
  });

  useEffect(() => {
    if (!activo) return;
    const intervalo = limitarIntervalo(intervaloS) * 1000;
    let vivo = true;
    let enCurso = false;
    let fallos = 0;
    let ultima = Date.now(); // los datos se acaban de cargar
    let reloj: ReturnType<typeof setTimeout> | undefined;
    const oculta = () => document.visibilityState === "hidden";

    function programar(ms: number) {
      clearTimeout(reloj);
      if (vivo && !oculta()) reloj = setTimeout(correr, ms);
    }

    async function correr() {
      if (!vivo || enCurso || oculta()) return;
      enCurso = true;
      ultima = Date.now();
      let siguiente = intervalo;
      try {
        await funciones.current.consultar();
        fallos = 0;
        if (vivo) funciones.current.alExito();
      } catch (error) {
        fallos += 1;
        siguiente = esperaTrasFallos(intervalo, fallos);
        if (vivo) funciones.current.alFallar(error, siguiente);
      } finally {
        enCurso = false;
      }
      programar(siguiente);
    }

    function alCambiarVisibilidad() {
      if (oculta()) clearTimeout(reloj);
      // Al volver: enseguida, pero sin bajar nunca del intervalo entre dos consultas.
      else if (!enCurso) programar(Math.max(0, intervalo - (Date.now() - ultima)));
    }

    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    programar(intervalo);
    return () => {
      vivo = false;
      clearTimeout(reloj);
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
    };
  }, [activo, intervaloS]);
}
