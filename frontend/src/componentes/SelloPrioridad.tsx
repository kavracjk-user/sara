import type { Prioridad } from "../api/tipos";

const CLASES: Record<Prioridad, string> = {
  Alta: "sello sello--alta",
  Media: "sello sello--media",
  Baja: "sello sello--baja",
  "Información insuficiente": "sello sello--insuficiente",
};

export function esPrioridad(valor: string | null | undefined): valor is Prioridad {
  return valor === "Alta" || valor === "Media" || valor === "Baja"
    || valor === "Información insuficiente";
}

/**
 * Sello de la prioridad SUGERIDA por SARA. El texto siempre acompaña al estilo (no depende
 * solo del color). «Información insuficiente» se muestra como tal: nunca como «Baja».
 */
export function SelloPrioridad({ nivel }: { nivel: string | null }) {
  if (!esPrioridad(nivel)) {
    return <span className="no-disponible">Sin prioridad sugerida</span>;
  }
  return <span className={CLASES[nivel]}>{nivel}</span>;
}
