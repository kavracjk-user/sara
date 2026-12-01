/**
 * El expediente en papel. Se monta solo mientras se imprime y reemplaza a la pantalla en
 * la hoja; la pantalla no cambia. Usa los mismos datos del caso, sin pedir nada más.
 */
import { useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { leerRelacionadas, numeroDeCaso } from "../../api/lectura";
import type { ExpedienteSalida, RelacionadaSalida } from "../../api/tipos";
import { SelloPrioridad } from "../../componentes/SelloPrioridad";
import { ETIQUETA_DECISION, ETIQUETA_TIPO, fechaUtc, fechaUtcSegundos } from "../formato";
import {
  agruparRelacionadas, fechaBolivia, horaUnica, MAX_GRUPOS, motivoEnPapel, rangoHoras,
  reglasDePagina,
} from "./impresionModelo";
import {
  camposDeLaAlerta, esNoDisponible, ESTADO_PASO, ETIQUETA_DATO, NOMBRE_PASO, textoValor,
} from "./modelo";
import { enPalabrasSimples } from "./reglas";
import { SugerenciaPrioridad } from "./SugerenciaPrioridad";

const FUENTES = ['600 16px "Fraunces"', '700 16px "Fraunces"', '400 16px "IBM Plex Sans"',
  '600 16px "IBM Plex Sans"', '400 16px "IBM Plex Mono"'];

/** La hora de impresión mientras se está imprimiendo; null el resto del tiempo. */
export function useImpresion(): string | null {
  const [momento, setMomento] = useState<string | null>(null);
  useEffect(() => {
    // Las fuentes del papel se piden antes: al imprimir ya no hay tiempo de esperarlas.
    for (const f of FUENTES) document.fonts?.load(f).catch(() => undefined);
    const antes = () => flushSync(() => setMomento(new Date().toISOString()));
    const despues = () => setMomento(null);
    window.addEventListener("beforeprint", antes);
    window.addEventListener("afterprint", despues);
    return () => {
      window.removeEventListener("beforeprint", antes);
      window.removeEventListener("afterprint", despues);
    };
  }, []);
  return momento;
}

export function VersionImpresa({ caso, modoDemo, impresoEn }: {
  caso: ExpedienteSalida;
  modoDemo: boolean;
  impresoEn: string;
}) {
  const numero = numeroDeCaso(caso);
  const nombre = numero ?? `sin número (alerta ${caso.id})`;
  const pie = `Expediente ${nombre} · SARA sugiere; decide el analista`
    + (modoDemo ? " · datos ficticios" : "");
  return (
    <div className="solo-impresion papel">
      <style>{reglasDePagina(pie)}</style>
      {modoDemo && <p className="impresion__aviso">DATOS FICTICIOS DE DEMOSTRACIÓN</p>}
      <Cabecera caso={caso} nombre={nombre} impresoEn={impresoEn} />
      <div className="papel__prioridad">
        <SugerenciaPrioridad caso={caso} textoMotivo={motivoEnPapel} />
      </div>
      <AlertaEnPapel caso={caso} />
      <EvidenciasEnPapel caso={caso} />
      <DiligenciasEnPapel caso={caso} />
      <RelacionadasEnPapel caso={caso} />
      <HistorialEnPapel caso={caso} />
    </div>
  );
}

function Cabecera({ caso, nombre, impresoEn }: {
  caso: ExpedienteSalida; nombre: string; impresoEn: string;
}) {
  const a = caso.alerta;
  const resumen = enPalabrasSimples(a.regla_id);
  const tipo = ETIQUETA_TIPO[a.tipo_alerta] ?? a.tipo_alerta;
  return (
    <header className="papel__cabecera">
      <div className="expediente__encabezado">
        <div className="expediente__titulo">
          <div className="etiqueta">Expediente N.º <span className="mono">{nombre}</span> · {tipo}</div>
          <h1>{resumen ?? "Esta regla no tiene un resumen en español."}</h1>
          <p className="papel__original">
            <span>Descripción original de Wazuh:</span>{" "}
            {a.regla_descripcion
              ? <q lang="en">{a.regla_descripcion}</q>
              : <span className="no-disponible">{textoValor(a.regla_descripcion)}</span>}
          </p>
        </div>
        <div className="expediente__sello">
          <SelloPrioridad nivel={caso.prioridad?.nivel ?? null} />
          <div className="etiqueta">Prioridad sugerida por SARA</div>
        </div>
      </div>
      <dl className="papel__datos">
        <div>
          <dt>Regla de Wazuh</dt>
          <dd className="mono">{a.regla_id ?? "—"} · nivel {a.regla_nivel ?? "no disponible"}</dd>
        </div>
        <div><dt>Activo</dt><dd>{textoValor(a.agente_nombre)}</dd></div>
        <div><dt>Criticidad del activo</dt><dd>{caso.prioridad?.importancia ?? "No disponible"}</dd></div>
        <div><dt>Alerta generada</dt><dd className="mono">{fechaUtcSegundos(a.marca_tiempo)}</dd></div>
        <div><dt>Investigada por SARA</dt><dd className="mono">{fechaUtcSegundos(caso.t0)}</dd></div>
        <div className="papel__impreso">
          <dt>Impreso</dt>
          <dd className="mono">{fechaBolivia(impresoEn)}<br />{fechaUtcSegundos(impresoEn)}</dd>
        </div>
      </dl>
    </header>
  );
}

function AlertaEnPapel({ caso }: { caso: ExpedienteSalida }) {
  const a = caso.alerta;
  const registro = caso.evidencia.find((e) => e.dato === "full_log");
  return (
    <section className="papel__junto">
      <h2>Alerta original</h2>
      <dl className="papel__datos">
        <div><dt>Marca de tiempo</dt><dd className="mono">{fechaUtc(a.marca_tiempo)}</dd></div>
        <div><dt>Id del agente</dt><dd className="mono">{textoValor(a.agente_id)}</dd></div>
        {camposDeLaAlerta(a).map(({ campo, valor }) => (
          <div key={campo}>
            <dt>{ETIQUETA_DATO[campo] ?? campo}</dt>
            <dd className={esNoDisponible(valor) ? "no-disponible" : "mono"}>{textoValor(valor)}</dd>
          </div>
        ))}
        <div><dt>Id en el índice</dt><dd className="mono">{caso.id}</dd></div>
      </dl>
      {registro && !esNoDisponible(registro.valor) && (
        <>
          <h3 className="etiqueta">Registro original (full_log)</h3>
          <pre className="papel__registro">{textoValor(registro.valor)}</pre>
        </>
      )}
    </section>
  );
}

function EvidenciasEnPapel({ caso }: { caso: ExpedienteSalida }) {
  const unica = horaUnica(caso.evidencia);
  return (
    <section className="papel__evidencias">
      <h2>Evidencias y cadena de custodia</h2>
      {caso.evidencia.length === 0 ? (
        <p className="no-disponible">El caso no tiene evidencias registradas.</p>
      ) : (
        <>
          <p className="papel__nota">
            {unica ? `Todos los datos se obtuvieron el ${unica}.` : "Cada fila indica cuándo se obtuvo el dato."}
            {" "}«Origen» es el campo de la alerta del que salió.
          </p>
          <table className="papel__tabla">
            <thead>
              <tr>
                <th scope="col">Ref.</th><th scope="col">Dato</th><th scope="col">Valor</th>
                <th scope="col">Origen</th>{!unica && <th scope="col">Obtenida</th>}
              </tr>
            </thead>
            <tbody>
              {caso.evidencia.map((e, i) => (
                <tr key={e.dato}>
                  <td className="mono">E-{String(i + 1).padStart(2, "0")}</td>
                  <td>{ETIQUETA_DATO[e.dato] ?? e.dato}</td>
                  <td className={esNoDisponible(e.valor) ? "no-disponible" : "mono papel__valor"}>
                    {textoValor(e.valor)}
                  </td>
                  <td className="mono">{e.procedencia ?? "la alerta no lo trae"}</td>
                  {!unica && <td className="mono">{fechaUtcSegundos(e.obtenida_en)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

/** Lista compacta: nombre en español, estado y un renglón de fuente y hora. Un paso que no
 * dio resultado conserva su explicación: fallar no es lo mismo que no encontrar nada. */
function DiligenciasEnPapel({ caso }: { caso: ExpedienteSalida }) {
  return (
    <section className="papel__junto">
      <h2>Diligencias realizadas</h2>
      <ol className="papel__pasos">
        {caso.pasos.map((p, i) => {
          const estado = ESTADO_PASO[p.estado];
          return (
            <li key={`${p.paso}-${i}`} data-estado={p.estado}>
              <span className="papel__marca" aria-hidden="true">{estado.marca}</span>
              <span className="papel__paso">
                <strong>{NOMBRE_PASO[p.paso] ?? p.paso}</strong> · {estado.texto}
              </span>
              <span className="papel__fuente mono">
                {fechaUtcSegundos(p.fin)}
                {p.fuente && ` · fuente: ${p.fuente}`}
                {p.procedencia && ` · ${p.procedencia}`}
                {p.reintentos > 0 && ` · reintentos: ${p.reintentos}`}
              </span>
              {p.estado !== "con_resultado" && (
                <span className="papel__explica">
                  {estado.explicacion}{p.error && ` Detalle registrado: ${p.error}`}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {caso.indicadores.length > 0 && (
        <p className="papel__nota">
          Indicadores extraídos:{" "}
          {caso.indicadores.map((x) => `${x.tipo} ${x.valor} (campo ${x.origen_campo})`).join("; ")}.
        </p>
      )}
    </section>
  );
}

function RelacionadasEnPapel({ caso }: { caso: ExpedienteSalida }) {
  const { situacion, total, mostradas } = leerRelacionadas(caso);
  const detalles = mostradas.map((m) => m.detalle).filter((d): d is RelacionadaSalida => d !== null);
  const grupos = agruparRelacionadas(detalles);
  const resto = grupos.length - MAX_GRUPOS;
  return (
    <section className="papel__junto">
      <h2>Alertas relacionadas</h2>
      {situacion === "fallida" ? (
        <p className="expediente__advertencia">
          La búsqueda <strong>falló</strong>: no se sabe si hay alertas relacionadas.
        </p>
      ) : situacion === "ninguna" ? <p>No se encontraron alertas relacionadas.</p>
        : situacion === "no_aplicable" ? <p>La búsqueda no aplica a esta alerta.</p>
        : situacion === "no_ejecutada" ? <p>La búsqueda no consta entre las diligencias de este caso.</p>
        : situacion === "sin_detalle" || situacion === "solo_ids" ? (
          <p className="expediente__advertencia">
            La búsqueda <strong>sí encontró</strong> alertas relacionadas
            {total === null ? "" : ` (${total})`}, pero la respuesta no trae su detalle.
          </p>
        ) : (
          <>
            <p className="papel__nota">
              {total !== null && total > detalles.length
                ? `La búsqueda encontró ${total}; los grupos resumen las ${detalles.length} con detalle.`
                : `${detalles.length} en total, agrupadas por regla, nivel y activo.`}
            </p>
            <ul className="papel__grupos">
              {grupos.slice(0, MAX_GRUPOS).map((g, i) => (
                <li key={i}>
                  Regla <span className="mono">{g.regla_id ?? "—"}</span> · nivel{" "}
                  {g.regla_nivel ?? "—"} · {g.agente_nombre ?? "activo sin nombre"} ·{" "}
                  <strong>×{g.total}</strong> ·{" "}
                  <span className="mono">{rangoHoras(g.desde, g.hasta)}</span>
                  {g.desde && g.sinHora > 0 && ` (${g.sinHora} sin hora)`}
                  {g.regla_descripcion && <> · <q lang="en">{g.regla_descripcion}</q></>}
                </li>
              ))}
            </ul>
            {resto > 0 && (
              <p className="papel__nota">
                y {resto} {resto === 1 ? "grupo" : "grupos"} más (ver pantalla o exportación)
              </p>
            )}
          </>
        )}
    </section>
  );
}

function HistorialEnPapel({ caso }: { caso: ExpedienteSalida }) {
  const decisiones = [...caso.decisiones]
    .sort((a, b) => Date.parse(a.registrada_en) - Date.parse(b.registrada_en));
  return (
    <section className={decisiones.length <= 4 ? "papel__junto" : undefined}>
      <h2>Historial de decisiones</h2>
      {decisiones.length === 0 ? <p>Sin decisión registrada del analista</p> : (
        <table className="papel__tabla papel__tabla--historial">
          <thead>
            <tr>
              <th scope="col">Decisión</th><th scope="col">Motivo</th>
              <th scope="col">Hora (la primera es t1)</th><th scope="col">Autor</th>
            </tr>
          </thead>
          <tbody>
            {decisiones.map((d, i) => (
              <tr key={`${d.registrada_en}-${i}`}>
                <td>
                  <strong>{ETIQUETA_DECISION[d.decision] ?? d.decision}</strong>
                  <br />prioridad considerada: {d.prioridad_considerada}
                </td>
                <td className="papel__motivo">{d.justificacion}</td>
                <td className="mono">{fechaUtcSegundos(d.registrada_en)}{i === 0 && " · t1"}</td>
                <td className="mono">{d.analista ?? "no registrado"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
