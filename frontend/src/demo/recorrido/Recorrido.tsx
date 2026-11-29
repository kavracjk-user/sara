/**
 * Recorrido guiado (solo modo demo), sin librerías. Resalta un elemento y explica en
 * una ficha fija. Teclado: flechas para avanzar y retroceder, Escape para salir. El
 * foco va a la ficha en cada paso y vuelve a donde estaba al cerrar.
 */
import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { PASOS_RECORRIDO, type PasoRecorrido } from "./pasos";
import "./recorrido.css";

const MARCA = "recorrido-foco";
const INTENTOS = 40;

export function Recorrido({ alCerrar, pasos = PASOS_RECORRIDO }: {
  alCerrar: () => void;
  pasos?: readonly PasoRecorrido[];
}) {
  const [indice, setIndice] = useState(0);
  const [ausente, setAusente] = useState<number | null>(null);
  const navegar = useNavigate();
  const { pathname } = useLocation();
  const ficha = useRef<HTMLDivElement>(null);
  const paso = pasos[indice] as PasoRecorrido;
  const ultimo = indice === pasos.length - 1;

  // Al cerrar, el foco vuelve al control que abrió el recorrido.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null;
    return () => {
      if (anterior?.isConnected) anterior.focus();
    };
  }, []);

  useEffect(() => {
    if (pathname !== paso.ruta) navegar(paso.ruta);
    // Solo al cambiar de paso: no se pelea con la navegación posterior.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [indice]);

  useEffect(() => {
    ficha.current?.focus();
  }, [indice]);

  // La pantalla puede tardar en cargar: se busca el elemento durante unos segundos.
  useEffect(() => {
    let elemento: Element | null = null;
    let intentos = 0;
    const buscar = () => {
      const encontrado = window.location.pathname === paso.ruta
        ? document.querySelector(paso.selector) : null;
      if (encontrado && encontrado !== elemento) {
        elemento?.classList.remove(MARCA);
        elemento = encontrado;
        elemento.classList.add(MARCA);
        // Lo alto se alinea arriba, para que la ficha (abajo) tape lo menos posible.
        const alto = elemento.getBoundingClientRect().height > window.innerHeight * 0.4;
        elemento.scrollIntoView?.({ block: alto ? "start" : "center" });
        setAusente(null);
      } else if (!encontrado && ++intentos === INTENTOS) {
        setAusente(indice);
      }
    };
    buscar();
    const reloj = setInterval(buscar, 150);
    return () => {
      clearInterval(reloj);
      elemento?.classList.remove(MARCA);
    };
  }, [indice, paso]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        alCerrar();
        return;
      }
      // Las flechas no se quitan a los campos de formulario.
      const origen = e.target as HTMLElement | null;
      if (origen?.closest?.("input, textarea, select")) return;
      if (e.key === "ArrowRight") setIndice((i) => Math.min(i + 1, pasos.length - 1));
      if (e.key === "ArrowLeft") setIndice((i) => Math.max(i - 1, 0));
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [alCerrar, pasos.length]);

  return (
    <div className="recorrido" role="dialog" aria-modal="false" aria-labelledby="r-titulo"
         aria-describedby="r-texto" ref={ficha} tabIndex={-1}>
      <div className="etiqueta">Recorrido · paso {indice + 1} de {pasos.length}</div>
      <h2 id="r-titulo">{paso.titulo}</h2>
      <p id="r-texto">{paso.texto}</p>
      {ausente === indice && (
        <p className="recorrido__ausente">
          Esta parte no está visible ahora (revisa los filtros o restablece la demostración).
        </p>
      )}
      <div className="recorrido__acciones">
        <button type="button" className="boton boton--secundario" disabled={indice === 0}
                onClick={() => setIndice(indice - 1)}>Anterior</button>
        <button type="button" className="boton"
                onClick={() => (ultimo ? alCerrar() : setIndice(indice + 1))}>
          {ultimo ? "Terminar" : "Siguiente"}
        </button>
        <button type="button" className="boton boton--secundario" onClick={alCerrar}>
          Salir (Esc)
        </button>
      </div>
    </div>
  );
}
