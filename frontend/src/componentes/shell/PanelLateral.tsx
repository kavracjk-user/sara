/**
 * Panel derecho. Desde 1360 px va fijo junto al contenido; por debajo se superpone (Esc
 * o tocar fuera lo cierran) y en el teléfono ocupa toda la pantalla.
 */
import { useRef, type ReactNode } from "react";
import { useDialogo } from "./useDialogo";
import { useMovil, usePanelFijo } from "./useAnchura";
import "./panel.css";

export function PanelLateral({ abierto, titulo, alCerrar, children }: {
  /** En panel superpuesto: si se está viendo. En panel fijo: si tiene algo elegido. */
  abierto: boolean;
  titulo: string;
  alCerrar: () => void;
  children: ReactNode;
}) {
  const fijo = usePanelFijo();
  const movil = useMovil();
  const caja = useRef<HTMLElement>(null);
  useDialogo(!fijo && abierto, caja, alCerrar);
  if (!fijo && !abierto) return null;
  const clase = fijo ? "fijo" : movil ? "movil" : "media";
  return (
    <>
      {!fijo && <div className="panel__velo" data-testid="velo-panel" onClick={alCerrar} />}
      <aside ref={caja} tabIndex={-1} className={`panel panel--${clase}`} aria-label={titulo}
             {...(!fijo ? { role: "dialog", "aria-modal": true } : {})}>
        {abierto && (
          <button type="button" className="panel__cerrar" aria-label="Cerrar el panel" onClick={alCerrar}>
            Cerrar
          </button>
        )}
        {children}
      </aside>
    </>
  );
}
