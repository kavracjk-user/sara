import type { CSSProperties } from "react";
import type { ExpedienteSalida } from "../../api/tipos";
import { ETIQUETA_DECISION } from "../formato";
import { DILIGENCIAS } from "./diligencias";
import { ESTADO_PASO } from "./modelo";

/** Resumen de una línea: alerta → 5 diligencias → prioridad → decisión. */
export function RutaCaso({ caso }: { caso: ExpedienteSalida }) {
  const ultima = caso.decisiones[caso.decisiones.length - 1];
  const validacion = caso.pasos.find((p) => p.paso === "P2_validacion");
  return (
    <nav className="ruta" aria-label="Ruta del caso">
      <ol>
        <li className="ruta__etapa">
          <span className="ruta__titulo">Alerta</span>
          <span className="mono">regla {caso.alerta.regla_id ?? "—"}</span>
        </li>
        <li className="ruta__etapa ruta__etapa--diligencias">
          <span className="ruta__titulo">5 diligencias de solo lectura</span>
          <ol className="ruta__diligencias">
            {DILIGENCIAS.map((d, orden) => {
              const estado = caso.pasos.find((p) => p.paso === d.paso)?.estado;
              const info = estado ? ESTADO_PASO[estado] : null;
              const texto = info?.texto ?? "No ejecutada";
              return (
                <li key={d.paso} className={`ruta__d ruta__d--${estado ?? "no_ejecutada"}`}
                    title={`${d.codigo} · ${d.corto}: ${texto}`}
                    style={{ "--orden": orden } as CSSProperties}>
                  <span className="ruta__marca" aria-hidden="true">{info?.marca ?? "·"}</span>
                  <span className="ruta__nombre">{d.corto}</span>
                  <span className={estado === "con_resultado" ? "visualmente-oculto" : "ruta__estado"}>
                    {texto}
                  </span>
                </li>
              );
            })}
          </ol>
          {validacion && validacion.estado !== "con_resultado" && (
            <span className="ruta__aviso">
              Además, la validación de campos: {ESTADO_PASO[validacion.estado].texto.toLowerCase()}.
            </span>
          )}
        </li>
        <li className="ruta__etapa">
          <span className="ruta__titulo">Prioridad sugerida</span>
          <strong>{caso.prioridad?.nivel ?? "Sin sugerencia"}</strong>
        </li>
        <li className={"ruta__etapa" + (ultima ? "" : " ruta__etapa--pendiente")}>
          <span className="ruta__titulo">Decisión del analista</span>
          <strong>
            {ultima ? `Hecha: ${ETIQUETA_DECISION[ultima.decision] ?? ultima.decision}` : "Pendiente"}
          </strong>
        </li>
      </ol>
    </nav>
  );
}
