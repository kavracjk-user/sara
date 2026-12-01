import { leerRelacionadas } from "../../api/lectura";
import type { ExpedienteSalida } from "../../api/tipos";
import { fechaUtc, fechaUtcSegundos } from "../formato";
import { camposDeLaAlerta, esNoDisponible, ETIQUETA_DATO, textoValor } from "./modelo";

function Valor({ valor }: { valor: unknown }) {
  return (
    <span className={esNoDisponible(valor) ? "no-disponible" : "mono expediente__valor"}>
      {textoValor(valor)}
    </span>
  );
}

export function AlertaOriginal({ caso }: { caso: ExpedienteSalida }) {
  const a = caso.alerta;
  const registro = caso.evidencia.find((e) => e.dato === "full_log");
  return (
    <section aria-labelledby="s-alerta">
      <h2 id="s-alerta">Alerta original</h2>
      <p className="expediente__descripcion">
        {a.regla_descripcion ?? <span className="no-disponible">{textoValor(a.regla_descripcion)}</span>}
      </p>
      <dl className="expediente__campos">
        <div><dt>Marca de tiempo de la alerta</dt><dd className="mono">{fechaUtc(a.marca_tiempo)}</dd></div>
        <div><dt>Id del agente</dt><dd><Valor valor={a.agente_id} /></dd></div>
        {camposDeLaAlerta(a).map(({ campo, valor }) => (
          <div key={campo}><dt>{ETIQUETA_DATO[campo] ?? campo}</dt><dd><Valor valor={valor} /></dd></div>
        ))}
      </dl>
      {registro && (
        <>
          <h3 className="etiqueta">Registro original (full_log)</h3>
          {esNoDisponible(registro.valor)
            ? <p className="no-disponible">Dato no disponible</p>
            : <pre className="expediente__registro">{textoValor(registro.valor)}</pre>}
        </>
      )}
      <p className="secundario expediente__ayuda">
        Id de la alerta en el índice: <span className="mono">{caso.id}</span>
      </p>
    </section>
  );
}

export function Evidencias({ caso }: { caso: ExpedienteSalida }) {
  return (
    <section aria-labelledby="s-evidencias" data-recorrido="evidencias">
      <h2 id="s-evidencias">Evidencias y cadena de custodia</h2>
      <p className="secundario expediente__ayuda">Cada dato indica de qué campo salió y cuándo se obtuvo.</p>
      {caso.evidencia.length === 0 ? (
        <p className="no-disponible">El caso no tiene evidencias registradas.</p>
      ) : (
        <table className="evidencias apilable">
          <thead>
            <tr>
              <th scope="col">Ref.</th><th scope="col">Dato</th><th scope="col">Valor</th>
              <th scope="col">Origen</th><th scope="col">Obtenida</th>
            </tr>
          </thead>
          <tbody>
            {caso.evidencia.map((e, i) => (
              <tr key={e.dato}>
                <td data-etiqueta="Ref." className="mono">E-{String(i + 1).padStart(2, "0")}</td>
                <td data-etiqueta="Dato">{ETIQUETA_DATO[e.dato] ?? e.dato}</td>
                <td data-etiqueta="Valor"><Valor valor={e.valor} /></td>
                <td data-etiqueta="Origen" className="mono secundario">
                  {e.procedencia ?? <span className="no-disponible">la alerta no lo trae</span>}
                </td>
                <td data-etiqueta="Obtenida" className="mono">{fechaUtcSegundos(e.obtenida_en)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function Relacionadas({ caso }: { caso: ExpedienteSalida }) {
  const { situacion, total, mostradas } = leerRelacionadas(caso);
  return (
    <section aria-labelledby="s-relacionadas">
      <h2 id="s-relacionadas">Alertas relacionadas</h2>
      {situacion === "fallida" ? (
        <p className="expediente__advertencia">
          La búsqueda <strong>falló</strong>: no se sabe si hay alertas relacionadas.
        </p>
      ) : situacion === "ninguna" ? (
        <p className="secundario">No se encontraron alertas relacionadas.</p>
      ) : situacion === "no_aplicable" ? (
        <p className="secundario">La búsqueda no aplica a esta alerta.</p>
      ) : situacion === "no_ejecutada" ? (
        <p className="no-disponible">La búsqueda no consta entre las diligencias de este caso.</p>
      ) : situacion === "sin_detalle" ? (
        <p className="expediente__advertencia">
          La búsqueda <strong>sí encontró</strong> alertas relacionadas
          {total === null ? "" : ` (${total})`}, pero la respuesta no trae su detalle. Pasa con los
          casos creados con una versión anterior de la API, que no lo guardaba.
        </p>
      ) : (
        <>
          <p className="secundario expediente__ayuda">
            {total !== null && total > mostradas.length
              ? `Se muestran ${mostradas.length} de ${total}.`
              : `${mostradas.length} en total.`}
          </p>
          {situacion === "solo_ids" && (
            <p className="expediente__advertencia">
              La API envió <strong>solo el id</strong> de cada alerta, sin regla, nivel ni hora.
            </p>
          )}
          <ul className="relacionadas">
            {mostradas.map(({ id, detalle }) => (
              <li key={id}>
                {detalle ? (
                  <>
                    <span>
                      Regla <span className="mono">{detalle.regla_id ?? "—"}</span> · nivel{" "}
                      <span className="mono">{detalle.regla_nivel ?? "—"}</span>
                      {detalle.agente_nombre && <> · {detalle.agente_nombre}</>}
                      {detalle.regla_descripcion && (
                        <span className="secundario relacionadas__texto">{detalle.regla_descripcion}</span>
                      )}
                    </span>
                    <span className="mono secundario">{fechaUtcSegundos(detalle.marca_tiempo)}</span>
                  </>
                ) : (
                  <span>Alerta <span className="mono expediente__valor">{id}</span></span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
