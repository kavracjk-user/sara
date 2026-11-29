import { useEffect, useState } from "react";
import type { EstadoPaso, ExpedienteSalida } from "../api/tipos";
import { DILIGENCIAS } from "./expediente/diligencias";
import { ESTADO_PASO } from "./expediente/modelo";

export const MS_POR_DILIGENCIA = 600;

/**
 * Modo REAL: la API no informa el avance, así que las 5 diligencias se muestran como
 * pendientes y solo corre el reloj. No hay avance simulado.
 */
export function EsperaReal() {
  const [segundos, setSegundos] = useState(0);
  useEffect(() => {
    const inicio = Date.now();
    const reloj = setInterval(() => setSegundos(Math.floor((Date.now() - inicio) / 1000)), 250);
    return () => clearInterval(reloj);
  }, []);
  return (
    <div className="progreso">
      <p role="status">
        Investigando la alerta. Puede tardar hasta 90 segundos. SARA no informa el avance de cada
        diligencia mientras trabaja.
      </p>
      <p className="mono progreso__reloj">
        Tiempo transcurrido: <span role="timer">{segundos}</span> s
      </p>
      <ol className="progreso__lista">
        {DILIGENCIAS.map((d) => (
          <li key={d.paso} data-marcada="no">
            <span className="progreso__marca" aria-hidden="true">·</span>
            <span><span className="mono">{d.codigo}</span> {d.corto}</span>
            <span className="progreso__estado">Pendiente</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Modo DEMO: repasa una a una las diligencias del caso ficticio ya creado. */
export function SimulacionDemo({ caso, alTerminar, msPorPaso = MS_POR_DILIGENCIA }: {
  caso: ExpedienteSalida;
  alTerminar: () => void;
  msPorPaso?: number;
}) {
  const [hechas, setHechas] = useState(0);
  useEffect(() => {
    // Al marcar la última se espera un intervalo más antes de abrir el expediente.
    const t = setTimeout(
      () => (hechas < DILIGENCIAS.length ? setHechas(hechas + 1) : alTerminar()), msPorPaso);
    return () => clearTimeout(t);
  }, [hechas, alTerminar, msPorPaso]);
  return (
    <div className="progreso">
      <p className="progreso__rotulo">Simulación de demostración · datos ficticios</p>
      <ol className="progreso__lista">
        {DILIGENCIAS.map((d, i) => {
          const marcada = i < hechas;
          const estado: EstadoPaso | undefined = caso.pasos.find((p) => p.paso === d.paso)?.estado;
          const info = estado ? ESTADO_PASO[estado] : null;
          return (
            <li key={d.paso} data-marcada={marcada ? "si" : "no"}>
              <span className="progreso__marca" aria-hidden="true">
                {marcada ? (info?.marca ?? "·") : "·"}
              </span>
              <span><span className="mono">{d.codigo}</span> {d.corto}</span>
              <span className="progreso__estado">
                {marcada ? (info?.texto ?? "No ejecutada") : "Pendiente"}
              </span>
            </li>
          );
        })}
      </ol>
      <p role="status" className="visualmente-oculto">
        {hechas} de {DILIGENCIAS.length} diligencias simuladas.
      </p>
    </div>
  );
}
