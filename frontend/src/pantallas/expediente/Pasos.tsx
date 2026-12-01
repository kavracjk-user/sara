import type { CSSProperties } from "react";
import { leerRelacionadas } from "../../api/lectura";
import type { ExpedienteSalida, PasoSalida } from "../../api/tipos";
import { ETIQUETA_TIPO, fechaUtcSegundos } from "../formato";
import {
  ESTADO_PASO, ETIQUETA_DATO, NOMBRE_PASO, PASO_CATALOGO, PASO_RELACIONADAS,
} from "./modelo";

/** Los pasos en orden, como fichas. Ningún paso se oculta, sea cual sea su estado. */
export function Pasos({ caso }: { caso: ExpedienteSalida }) {
  return (
    <section aria-labelledby="s-pasos">
      <h2 id="s-pasos">Diligencias realizadas</h2>
      <ol className="pasos">
        {caso.pasos.map((paso, i) => (
          <Ficha key={`${paso.paso}-${i}`} orden={i} paso={paso} caso={caso} />
        ))}
      </ol>
    </section>
  );
}

function Ficha({ orden, paso, caso }: {
  orden: number;
  paso: PasoSalida;
  caso: ExpedienteSalida;
}) {
  const estado = ESTADO_PASO[paso.estado];
  return (
    <li className={`ficha ficha--${paso.estado}`} data-estado={paso.estado}
        style={{ "--orden": orden } as CSSProperties}>
      <span className="ficha__marca" aria-hidden="true">{estado.marca}</span>
      <div className="ficha__cuerpo">
        <div className="ficha__cabeza">
          <h3>
            <span className="mono">{paso.paso}</span> · {NOMBRE_PASO[paso.paso] ?? paso.paso}
          </h3>
          <span className="ficha__estado">{estado.texto}</span>
        </div>
        {paso.estado !== "con_resultado" && <p className="ficha__explicacion">{estado.explicacion}</p>}
        {paso.error && (
          <p className="ficha__error">
            Detalle registrado: <span className="mono">{paso.error}</span>
          </p>
        )}
        {paso.estado === "con_resultado" && <Resultado paso={paso} caso={caso} />}
        <p className="ficha__pie mono">
          {fechaUtcSegundos(paso.fin)}
          {paso.fuente && <> · fuente: {paso.fuente}</>}
          {paso.procedencia && <> · {paso.procedencia}</>}
          {paso.reintentos > 0 && <> · reintentos: {paso.reintentos}</>}
        </p>
      </div>
    </li>
  );
}

/**
 * La API no entrega el resultado de cada paso, solo su estado; aquí se muestra la parte
 * del expediente que ese paso produce.
 */
function Resultado({ paso, caso }: { paso: PasoSalida; caso: ExpedienteSalida }) {
  const a = caso.alerta;
  switch (paso.paso) {
    case "P1_lectura_alerta":
      return <p>{caso.evidencia.length} datos obtenidos de la alerta (ver «Evidencias»).</p>;
    case "P2_normalizacion":
      return (
        <p>
          Tipo de alerta: {ETIQUETA_TIPO[a.tipo_alerta] ?? a.tipo_alerta}.{" "}
          {a.campos_ausentes.length === 0
            ? "No faltan campos obligatorios."
            : `Campos obligatorios ausentes: ${a.campos_ausentes
                .map((c) => ETIQUETA_DATO[c] ?? c).join(", ")}.`}
        </p>
      );
    case "P3_indicadores":
      return (
        <ul className="ficha__lista">
          {caso.indicadores.map((ind) => (
            <li key={`${ind.tipo}-${ind.valor}`}>
              {ind.tipo}: <span className="mono">{ind.valor}</span>{" "}
              <span className="secundario">(campo {ind.origen_campo})</span>
            </li>
          ))}
        </ul>
      );
    case PASO_CATALOGO:
      return (
        <p>
          {a.agente_nombre ?? "Activo sin nombre"}: importancia{" "}
          {caso.prioridad?.importancia ?? "no disponible"}.
        </p>
      );
    case PASO_RELACIONADAS:
    {
      const { total } = leerRelacionadas(caso);
      return (
        <p>
          {total === null
            ? "Encontró alertas relacionadas, pero la respuesta no dice cuántas"
            : `${total} alerta(s) relacionada(s)`}{" "}
          (ver «Alertas relacionadas»).
        </p>
      );
    }
    default:
      return null;
  }
}
