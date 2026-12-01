/** Tres anchuras: móvil (<768), mediana (768–1279) y grande (≥1280). */
import { useEffect, useState } from "react";

export type Anchura = "movil" | "media" | "grande";

export const CONSULTA_MOVIL = "(max-width: 767px)";
export const CONSULTA_MEDIA = "(max-width: 1279px)";

function leer(): Anchura {
  // Sin matchMedia (pruebas, navegadores muy viejos) se asume pantalla grande.
  if (typeof window.matchMedia !== "function") return "grande";
  if (window.matchMedia(CONSULTA_MOVIL).matches) return "movil";
  return window.matchMedia(CONSULTA_MEDIA).matches ? "media" : "grande";
}

export function useAnchura(): Anchura {
  const [anchura, setAnchura] = useState<Anchura>(leer);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const listas = [CONSULTA_MOVIL, CONSULTA_MEDIA].map((c) => window.matchMedia(c));
    const actualizar = () => setAnchura(leer());
    for (const l of listas) l.addEventListener("change", actualizar);
    return () => {
      for (const l of listas) l.removeEventListener("change", actualizar);
    };
  }, []);
  return anchura;
}
