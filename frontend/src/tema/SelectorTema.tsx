import { useState } from "react";
import { fijarTema, leerTema, PREFERENCIAS, type PreferenciaTema } from "./tema";
import "./tema.css";

/** «Tema: Oscuro · Claro · Sistema». Solo texto, sin iconos; la elección va en negrita. */
export function SelectorTema() {
  const [elegido, setElegido] = useState<PreferenciaTema>(leerTema);
  function elegir(valor: PreferenciaTema) {
    setElegido(valor);
    fijarTema(valor);
  }
  return (
    <div className="tema" role="group" aria-label="Tema de la interfaz">
      <span className="tema__rotulo">Tema:</span>
      {PREFERENCIAS.map((p, i) => (
        <span key={p.valor} className="tema__opcion">
          {i > 0 && <span className="tema__sep" aria-hidden="true">·</span>}
          <button type="button" className="tema__boton" aria-pressed={elegido === p.valor}
                  onClick={() => elegir(p.valor)}>
            {p.nombre}
          </button>
        </span>
      ))}
    </div>
  );
}
