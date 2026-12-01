/**
 * Vista «Evaluación»: carga local del archivo de los 12 pares. Sin archivo no se muestra
 * ninguna cifra. En la demo se ven valores de ejemplo, rotulados.
 */
import { createContext, useContext, useState, type ChangeEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { EVALUACION_EJEMPLO } from "../../demo/evaluacionEjemplo";
import { useSesionActiva } from "../../sesion/sesion";
import { leerEvaluacion, PARES, resultados, TAMANO_MAXIMO, type Par } from "./calculo";
import "./evaluacion.css";

interface Cargado {
  nombre: string;
  pares: Par[];
}

const Contexto = createContext<[Cargado | null, (c: Cargado | null) => void] | null>(null);

/** El archivo cargado se queda en memoria mientras dura la sesión. */
export function ProveedorEvaluacion({ children }: { children: ReactNode }) {
  const estado = useState<Cargado | null>(null);
  return <Contexto.Provider value={estado}>{children}</Contexto.Provider>;
}

function useEvaluacion() {
  const valor = useContext(Contexto);
  if (!valor) throw new Error("Evaluacion necesita ProveedorEvaluacion");
  return valor;
}

const numero = (n: number) => n.toLocaleString("es-BO", { maximumFractionDigits: 1 });

export function Evaluacion() {
  const { modoDemo } = useSesionActiva();
  const [cargado, setCargado] = useEvaluacion();
  const [errores, setErrores] = useState<string[]>([]);
  const ejemplo = !cargado && modoDemo;
  const pares = cargado?.pares ?? (ejemplo ? EVALUACION_EJEMPLO : null);

  async function elegir(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    const lectura = archivo.size > TAMANO_MAXIMO
      ? { errores: ["El archivo es demasiado grande."] }
      : leerEvaluacion(await archivo.text());
    if ("errores" in lectura) {
      setErrores(lectura.errores);
      setCargado(null);
    } else {
      setErrores([]);
      setCargado({ nombre: archivo.name, pares: lectura.pares });
    }
  }

  return (
    <main className="pagina evaluacion" id="contenido" tabIndex={-1}>
      <div>
        <h1>Evaluación</h1>
        <p className="secundario">
          Comparación manual frente a SARA a partir de un archivo con los {PARES} pares. Se lee
          en tu navegador y no se envía a ningún sitio. Esta pantalla solo calcula: no
          comprueba cómo se midieron los tiempos ni quién fijó la prioridad de referencia.
        </p>
      </div>

      <div className="evaluacion__carga">
        <label className="campo">
          <span>Archivo JSON de la evaluación</span>
          <input type="file" accept="application/json,.json" onChange={elegir} />
        </label>
        {cargado && (
          <>
            <span className="mono">{cargado.nombre}</span>
            <button type="button" className="boton boton--secundario" onClick={() => setCargado(null)}>
              Quitar el archivo
            </button>
          </>
        )}
        <Link to="/exportacion">Exportar los casos (insumo de la evaluación)</Link>
      </div>
      <p className="secundario evaluacion__formato">
        Campos de cada par: <code>caso</code>, <code>tiempo_manual_min</code>,{" "}
        <code>tiempo_sara_min</code>, <code>prioridad_sara</code>, <code>prioridad_experto</code>.
      </p>

      {errores.length > 0 && (
        <div className="evaluacion__errores" role="alert">
          <strong>No se cargó el archivo.</strong>
          <ul>{errores.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
      {ejemplo && (
        <p className="evaluacion__ejemplo">
          <strong>Valores de ejemplo.</strong> No son mediciones ni resultados de la evaluación.
        </p>
      )}
      {!pares && <p className="secundario">Sin archivo cargado no se muestra ninguna cifra.</p>}
      {pares && <Resultados pares={pares} ejemplo={ejemplo} />}
    </main>
  );
}

function Resultados({ pares, ejemplo }: { pares: Par[]; ejemplo: boolean }) {
  const r = resultados(pares);
  const maximo = Math.max(...pares.flatMap((p) => [p.tiempo_manual_min, p.tiempo_sara_min]));
  const x = (m: number) => 92 + (m / maximo) * 500;
  return (
    <>
      <section aria-label={ejemplo ? "Resultados con valores de ejemplo" : "Resultados"}>
        <dl className="evaluacion__cifras">
          <div><dt>Media manual</dt><dd>{numero(r.mediaManual)} min</dd></div>
          <div><dt>Media con SARA</dt><dd>{numero(r.mediaSara)} min</dd></div>
          <div>
            <dt>{r.reduccion >= 0 ? "Reducción de la media" : "Aumento de la media"}</dt>
            <dd>{numero(Math.abs(r.reduccion))} %</dd>
          </div>
          <div><dt>Coincidencias de prioridad</dt><dd>{r.coincidencias} de {r.total}</dd></div>
        </dl>
      </section>
      <figure className="evaluacion__grafico">
        <figcaption>
          Minutos por par · ○ manual · ● SARA{ejemplo ? " · VALORES DE EJEMPLO" : ""}
        </figcaption>
        <svg viewBox={`0 0 640 ${pares.length * 22 + 24}`} role="img"
             aria-label={pares.map((p) => `${p.caso}: manual ${p.tiempo_manual_min}, SARA ${p.tiempo_sara_min} minutos`).join("; ")}>
          {pares.map((p, i) => {
            const y = i * 22 + 14;
            return (
              <g key={p.caso} data-par={p.caso}>
                <text x="0" y={y + 4} className="evaluacion__etiqueta">{p.caso.slice(0, 12)}</text>
                <line x1={x(p.tiempo_manual_min)} x2={x(p.tiempo_sara_min)} y1={y} y2={y} className="evaluacion__union" />
                <circle cx={x(p.tiempo_manual_min)} cy={y} r="5" className="evaluacion__manual" />
                <circle cx={x(p.tiempo_sara_min)} cy={y} r="4" className="evaluacion__sara" />
              </g>
            );
          })}
          <text x={x(0)} y={pares.length * 22 + 20} className="evaluacion__etiqueta">0</text>
          <text x={x(maximo)} y={pares.length * 22 + 20} textAnchor="end" className="evaluacion__etiqueta">{numero(maximo)} min</text>
        </svg>
      </figure>
      <table className="evaluacion__tabla apilable">
        <caption className="visualmente-oculto">Pares cargados</caption>
        <thead>
          <tr><th scope="col">Caso</th><th scope="col">Manual (min)</th><th scope="col">SARA (min)</th>
              <th scope="col">Prioridad SARA</th><th scope="col">Prioridad experto</th><th scope="col">¿Coincide?</th></tr>
        </thead>
        <tbody>
          {pares.map((p) => (
            <tr key={p.caso}>
              <td data-etiqueta="Caso" className="mono">{p.caso}</td>
              <td data-etiqueta="Manual (min)" className="mono">{numero(p.tiempo_manual_min)}</td>
              <td data-etiqueta="SARA (min)" className="mono">{numero(p.tiempo_sara_min)}</td>
              <td data-etiqueta="Prioridad SARA">{p.prioridad_sara}</td>
              <td data-etiqueta="Prioridad experto">{p.prioridad_experto}</td>
              <td data-etiqueta="¿Coincide?">{p.prioridad_sara === p.prioridad_experto ? "Sí" : "No"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
