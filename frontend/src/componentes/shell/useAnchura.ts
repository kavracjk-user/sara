/** Consultas de anchura. Sin matchMedia (pruebas, navegadores muy viejos) vale el
 * valor «de escritorio» que indique quien pregunta. */
import { useEffect, useState } from "react";

export const CONSULTA_MOVIL = "(max-width: 767px)";
/** Desde aquí el menú va desplegado junto al contenido. */
export const CONSULTA_MENU_FIJO = "(min-width: 1280px)";
/** Desde aquí el panel derecho va fijo; por debajo se superpone. */
export const CONSULTA_PANEL_FIJO = "(min-width: 1360px)";

export function useConsulta(consulta: string, porDefecto: boolean): boolean {
  const leer = () => (typeof window.matchMedia === "function"
    ? window.matchMedia(consulta).matches : porDefecto);
  const [cumple, setCumple] = useState(leer);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const lista = window.matchMedia(consulta);
    const actualizar = () => setCumple(lista.matches);
    lista.addEventListener("change", actualizar);
    actualizar();
    return () => lista.removeEventListener("change", actualizar);
  }, [consulta]);
  return cumple;
}

export const useMovil = () => useConsulta(CONSULTA_MOVIL, false);
export const useMenuAmplio = () => useConsulta(CONSULTA_MENU_FIJO, true);
export const usePanelFijo = () => useConsulta(CONSULTA_PANEL_FIJO, true);
