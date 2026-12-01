/** Tamaño real de un contenedor y del `rem`. Sin ResizeObserver (pruebas) vale el de
 * escritorio. */
import { useEffect, useRef, useState } from "react";

export interface Medida { ancho: number; alto: number; rem: number }
export const MEDIDA_POR_DEFECTO: Medida = { ancho: 1100, alto: 640, rem: 16 };

export function useMedida<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [medida, setMedida] = useState<Medida>(MEDIDA_POR_DEFECTO);
  useEffect(() => {
    const caja = ref.current;
    if (!caja || typeof ResizeObserver !== "function") return;
    const observador = new ResizeObserver(() => {
      const ancho = caja.clientWidth;
      const alto = caja.clientHeight;
      if (!ancho || !alto) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setMedida({ ancho, alto, rem });
    });
    observador.observe(caja);
    return () => observador.disconnect();
  }, []);
  return [ref, medida] as const;
}
