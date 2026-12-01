/** Iconos propios en SVG (sin dependencias). Decorativos: el nombre va en texto. */
import type { ReactNode } from "react";

function Icono({ children }: { children: ReactNode }) {
  return (
    <svg className="icono" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true"
         focusable="false" fill="none" stroke="currentColor" strokeWidth="1.6"
         strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}

export const IconoCasos = () => (
  <Icono><path d="M3 5h14M3 10h14M3 15h9" /></Icono>
);
export const IconoEnVivo = () => (
  <Icono><circle cx="10" cy="10" r="2.5" /><path d="M5.5 5.5a6.4 6.4 0 0 0 0 9M14.5 5.5a6.4 6.4 0 0 1 0 9" /></Icono>
);
export const IconoComo = () => (
  <Icono><circle cx="10" cy="10" r="7.5" /><path d="M8 7.8a2.1 2.1 0 1 1 2.7 2c-.5.2-.7.6-.7 1.2v.4M10 14.2v.1" /></Icono>
);
export const IconoEvaluacion = () => (
  <Icono><path d="M3 17h14M6 17v-5M10 17V5M14 17V9" /></Icono>
);
export const IconoExportar = () => (
  <Icono><path d="M10 3v9M6.5 8.5 10 12l3.5-3.5M4 14v3h12v-3" /></Icono>
);
export const IconoSalir = () => (
  <Icono><path d="M8 4H4v12h4M12 6.5 15.5 10 12 13.5M15 10H8" /></Icono>
);
export const IconoMenu = () => <Icono><path d="M3 5h14M3 10h14M3 15h14" /></Icono>;
export const IconoCerrar = () => <Icono><path d="M5 5l10 10M15 5 5 15" /></Icono>;
export const IconoContraer = ({ contraido }: { contraido: boolean }) => (
  <Icono>
    <rect x="3" y="4" width="14" height="12" rx="2" /><path d="M8 4v12" />
    <path d={contraido ? "M11.5 8l2 2-2 2" : "M13.5 8l-2 2 2 2"} />
  </Icono>
);
