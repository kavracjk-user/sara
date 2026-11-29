import { useId, useState } from "react";
import "./como-funciona.css";

const PASOS = [
  "Wazuh genera la alerta.",
  "SARA investiga con 5 diligencias de solo lectura.",
  "SARA sugiere una prioridad y muestra sus motivos.",
  "El analista decide y queda registrado.",
];

/** Franja «Cómo funciona», plegable. */
export function ComoFunciona({ abiertaAlInicio }: { abiertaAlInicio: boolean }) {
  const [abierta, setAbierta] = useState(abiertaAlInicio);
  const idLista = useId();
  return (
    <section className="como" aria-label="Cómo funciona SARA">
      <button type="button" className="como__boton" aria-expanded={abierta} aria-controls={idLista}
              onClick={() => setAbierta((a) => !a)}>
        <span>Cómo funciona</span>
        <span className="como__accion">{abierta ? "Ocultar" : "Mostrar"}</span>
      </button>
      <ol id={idLista} className="como__pasos" hidden={!abierta}>
        {PASOS.map((texto, i) => (
          <li key={texto}>
            <span className="como__numero mono" aria-hidden="true">{i + 1}</span>
            <span>{texto}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
