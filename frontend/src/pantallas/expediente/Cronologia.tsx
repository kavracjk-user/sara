/** Línea de tiempo e indicadores del caso. Solo en pantalla: el papel no cambia. */
import type { ExpedienteSalida } from "../../api/tipos";
import { ETIQUETA_DECISION, fechaUtcSegundos } from "../formato";

interface Hito {
  hora: string | null | undefined;
  texto: string;
}

/** Hitos con las horas que entrega la API; ninguno se calcula ni se supone. */
export function hitos(caso: ExpedienteSalida): Hito[] {
  const ultimoPaso = caso.pasos.map((p) => p.fin).filter(Boolean).sort().at(-1);
  return [
    { hora: caso.alerta.marca_tiempo, texto: "Alerta generada en Wazuh" },
    { hora: caso.t0, texto: "SARA investiga (t0)" },
    { hora: ultimoPaso, texto: "Última diligencia terminada" },
    ...[...caso.decisiones]
      .sort((a, b) => Date.parse(a.registrada_en) - Date.parse(b.registrada_en))
      .map((d, i) => ({
        hora: d.registrada_en,
        texto: `Decisión: ${ETIQUETA_DECISION[d.decision] ?? d.decision}${i === 0 ? " (t1)" : ""}`,
      })),
  ];
}

export function LineaDeTiempo({ caso }: { caso: ExpedienteSalida }) {
  return (
    <section aria-labelledby="s-tiempo" className="no-imprimir">
      <h2 id="s-tiempo">Línea de tiempo</h2>
      <ol className="cronologia">
        {hitos(caso).map((h, i) => (
          <li key={`${i}-${h.texto}`}>
            <span className="mono">{fechaUtcSegundos(h.hora)}</span>
            <span>{h.texto}</span>
          </li>
        ))}
        {caso.decisiones.length === 0 && (
          <li className="cronologia__pendiente">
            <span className="mono">—</span><span>Decisión del analista pendiente (t1)</span>
          </li>
        )}
      </ol>
    </section>
  );
}

export function Indicadores({ caso }: { caso: ExpedienteSalida }) {
  return (
    <section aria-labelledby="s-indicadores" className="no-imprimir">
      <h2 id="s-indicadores">Indicadores</h2>
      {caso.indicadores.length === 0 ? (
        <p className="secundario">No se extrajeron indicadores de esta alerta.</p>
      ) : (
        <ul className="indicadores">
          {caso.indicadores.map((i) => (
            <li key={`${i.tipo}-${i.valor}`}>
              <span className="secundario">{i.tipo}</span>
              <span className="mono expediente__valor">{i.valor}</span>
              <span className="secundario">campo {i.origen_campo}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
