/**
 * Panel derecho. En pantalla grande va fijo junto al contenido; en mediana se superpone
 * (Esc o tocar fuera lo cierran) y en el teléfono ocupa toda la pantalla.
 */
import { useRef, type ReactNode } from "react";
import { IconoCerrar } from "./iconos";
import { useDialogo } from "./useDialogo";
import type { Anchura } from "./useAnchura";

export function PanelLateral({ anchura, abierto, titulo, alCerrar, children }: {
  anchura: Anchura;
  abierto: boolean;
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
}) {
  const caja = useRef<HTMLElement>(null);
  const superpuesto = anchura !== "grande";
  useDialogo(superpuesto && abierto, caja, alCerrar);
  if (superpuesto && !abierto) return null;
  return (
    <>
      {superpuesto && <div className="panel__velo" data-testid="velo-panel" onClick={alCerrar} />}
      <aside ref={caja} tabIndex={-1}
             className={`panel panel--${superpuesto ? anchura : "fijo"}`} aria-label={titulo}
             {...(superpuesto ? { role: "dialog", "aria-modal": true } : {})}>
        {abierto && (
          <button type="button" className="panel__cerrar" aria-label="Cerrar el panel" onClick={alCerrar}>
            <IconoCerrar />
          </button>
        )}
        {children}
      </aside>
    </>
  );
}
