import { useState } from "react";
import type { ResumenCaso } from "../../api/tipos";
import { textoValor } from "../expediente/modelo";
import { fechaUtcSegundos } from "../formato";
import "./en-vivo.css";

export const LLEGADAS_VISIBLES = 5;

export function ultimasLlegadas(casos: readonly ResumenCaso[]): ResumenCaso[] {
  return [...casos]
    .sort((a, b) => (Date.parse(b.t0) || 0) - (Date.parse(a.t0) || 0))
    .slice(0, LLEGADAS_VISIBLES);
}

/** Plegado por defecto. Sale de los casos ya cargados: no pide ni inventa nada. */
export function PanelActividad({ casos }: { casos: readonly ResumenCaso[] }) {
  const [abierto, setAbierto] = useState(false);
  const ultimas = ultimasLlegadas(casos);
  return (
    <section className="actividad" aria-label="Actividad">
      <button type="button" className="actividad__cabeza" aria-expanded={abierto}
              aria-controls="actividad-cuerpo" onClick={() => setAbierto(!abierto)}>
        <span>Actividad</span>
        <span className="actividad__accion">{abierto ? "Ocultar" : "Mostrar"}</span>
      </button>
      {abierto && (
        <div id="actividad-cuerpo" className="actividad__cuerpo">
          <p>
            Últimas llegadas entre los casos cargados. La hora es cuando SARA investigó la
            alerta.
          </p>
          {ultimas.length === 0 ? (
            <p className="no-disponible">No hay casos cargados.</p>
          ) : (
            <ol>
              {ultimas.map((c) => (
                <li key={c.id}>
                  <span className="mono">{fechaUtcSegundos(c.t0)}</span>
                  <span>regla <span className="mono">{c.regla_id ?? "—"}</span></span>
                  <span>{textoValor(c.agente_nombre)}</span>
                  <strong>{c.prioridad_sugerida ?? "Sin sugerencia"}</strong>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </section>
  );
}
