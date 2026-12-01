import type { ExpedienteSalida } from "../../api/tipos";
import {
  COLUMNAS_MATRIZ, datosFaltantes, estadoDe, FILAS_MATRIZ, MATRIZ, PASO_CATALOGO,
  subidaPorRelacionadas, ETIQUETA_DATO,
} from "./modelo";

export function SugerenciaPrioridad({ caso, textoMotivo = (m) => m }: {
  caso: ExpedienteSalida;
  /** Cómo se escribe cada motivo (el papel cambia códigos por nombres). */
  textoMotivo?: (motivo: string) => string;
}) {
  const p = caso.prioridad;
  if (!p) {
    return (
      <section aria-labelledby="s-prioridad">
        <h2 id="s-prioridad">Prioridad sugerida</h2>
        <p className="no-disponible">Este caso no tiene prioridad sugerida.</p>
      </section>
    );
  }
  const insuficiente = p.nivel === "Información insuficiente";
  const subida = subidaPorRelacionadas(p.motivos);
  const catalogoFallido = estadoDe(caso.pasos, PASO_CATALOGO) === "fallido";

  return (
    <section aria-labelledby="s-prioridad" data-recorrido="porque">
      <h2 id="s-prioridad">Prioridad sugerida: por qué</h2>
      <p className="secundario expediente__ayuda">
        Sugerencia de SARA: <strong>{p.nivel}</strong>. La decisión es del analista.
      </p>

      {insuficiente && (
        <div className="expediente__falta">
          <h3>Qué dato faltó</h3>
          <ul>
            {datosFaltantes(caso).map((d) => <li key={d}>{d}</li>)}
            {caso.alerta.campos_ausentes.map((c) => (
              <li key={c}>Campo obligatorio ausente en la alerta: {ETIQUETA_DATO[c] ?? c}.</li>
            ))}
          </ul>
          <p>La falta de datos no equivale a un riesgo bajo.</p>
        </div>
      )}

      {subida && (
        <p className="expediente__subida">
          Las alertas relacionadas subieron la sugerencia un nivel: de <strong>{subida.de}</strong> a{" "}
          <strong>{subida.a}</strong>.
        </p>
      )}
      {!subida && p.corroborada && (
        <p className="expediente__subida">
          Las alertas relacionadas corroboran la actividad; la sugerencia ya estaba en el nivel máximo.
        </p>
      )}

      {catalogoFallido && (
        <p className="expediente__advertencia">
          <strong>Atención:</strong> la consulta al catálogo de activos <strong>falló</strong>. Si un
          motivo dice que el activo «no figura en el catálogo», léelo como «no se pudo consultar».
        </p>
      )}

      <ol className="expediente__motivos">
        {p.motivos.map((m, i) => <li key={`${i}-${m}`}>{textoMotivo(m)}</li>)}
      </ol>

      <div className="expediente__matriz-caja">
        <table className="expediente__matriz">
          <caption>
            Tabla de criterios. Filas: nivel de la alerta. Columnas: importancia del activo. Los
            umbrales están pendientes del tutor. La celda marcada es anterior a la subida por
            alertas relacionadas.
          </caption>
          <thead>
            <tr>
              <td />
              {COLUMNAS_MATRIZ.map((c) => (
                <th key={c} scope="col">{c === "No catalogado" ? "No cat." : c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FILAS_MATRIZ.map((fila) => (
              <tr key={fila}>
                <th scope="row">{fila}</th>
                {MATRIZ[fila].map((valor, i) => {
                  const marcada = p.nivel_alerta === fila && p.importancia === COLUMNAS_MATRIZ[i];
                  return (
                    <td key={COLUMNAS_MATRIZ[i]}>
                      <span className={marcada ? "expediente__celda--caso" : undefined}>
                        {valor}
                        {marcada && <span className="visualmente-oculto"> (celda de este caso)</span>}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
