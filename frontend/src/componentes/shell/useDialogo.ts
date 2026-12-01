/** Cajón o panel superpuesto: el foco entra al abrir; Esc cierra; al cerrar, vuelve. */
import { useEffect, useRef, type RefObject } from "react";

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export function useDialogo(abierto: boolean, contenedor: RefObject<HTMLElement | null>,
                           cerrar: () => void): void {
  const cerrarRef = useRef(cerrar);
  useEffect(() => {
    cerrarRef.current = cerrar;
  });
  useEffect(() => {
    if (!abierto) return;
    const anterior = document.activeElement as HTMLElement | null;
    const caja = contenedor.current;
    (caja?.querySelector<HTMLElement>(ENFOCABLES) ?? caja)?.focus();

    function tecla(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        cerrarRef.current();
        return;
      }
      if (e.key !== "Tab" || !caja) return;
      // El foco no sale mientras está abierto.
      const lista = [...caja.querySelectorAll<HTMLElement>(ENFOCABLES)];
      const primero = lista[0];
      const ultimo = lista[lista.length - 1];
      if (!primero || !ultimo) return;
      if (e.shiftKey && document.activeElement === primero) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && document.activeElement === ultimo) {
        e.preventDefault();
        primero.focus();
      }
    }

    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      // Solo se devuelve si el foco seguía dentro (o quedó en la página).
      const activo = document.activeElement;
      if (anterior?.isConnected && (!activo || activo === document.body || caja?.contains(activo))) {
        anterior.focus();
      }
    };
  }, [abierto, contenedor]);
}
