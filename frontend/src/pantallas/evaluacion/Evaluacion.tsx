/**
 * Vista «Evaluación»: carga local del archivo de los 12 pares. Sin archivo no se muestra
 * ninguna cifra. En la demo se ven valores de ejemplo, rotulados.
 */
import { createContext, useContext, useState, type ChangeEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { FormatoExportacion } from "../../api/tipos";
import { PanelLateral } from "../../componentes/shell/PanelLateral";
import { usePanelFijo } from "../../componentes/shell/useAnchura";
import { EVALUACION_EJEMPLO } from "../../demo/evaluacionEjemplo";
import { useSesionActiva } from "../../sesion/sesion";
import { guardarBlob, nombreArchivo } from "../exportacion/archivo";
import { leerEvaluacion, PARES, resultados, TAMANO_MAXIMO, type Par } from "./calculo";
import { Grafico } from "./Grafico";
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
  const panelFijo = usePanelFijo();
  const [panel, setPanel] = useState(false);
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
    <div className="con-panel">
      <main className="pagina evaluacion" id="contenido" tabIndex={-1}>
        <header className="evaluacion__cabeza">
          <div>
            <h1>Evaluación</h1>
            <p className="evaluacion__subtitulo">
              {PARES} pares de casos: investigación manual frente a investigación con SARA
            </p>
            {ejemplo && (
              <p className="evaluacion__ejemplo">
                <strong>Valores de ejemplo</strong> para el diseño. No son mediciones ni resultados:
                los reales salen de la prueba con los {PARES} pares.
              </p>
            )}
          </div>
          <Descargas />
        </header>

        <div className="evaluacion__carga">
          <label className="boton boton--secundario evaluacion__elegir">
            Cargar archivo JSON de la evaluación
            <input type="file" className="visualmente-oculto" accept="application/json,.json"
                   onChange={elegir} />
          </label>
          <span className="evaluacion__archivo" role="status">
            {cargado ? cargado.nombre : "Ningún archivo cargado"}
          </span>
          {cargado && (
            <button type="button" className="boton boton--secundario" onClick={() => setCargado(null)}>
              Quitar el archivo
            </button>
          )}
          {!panelFijo && (
            <button type="button" className="boton boton--secundario" aria-haspopup="dialog"
                    onClick={() => setPanel(true)}>
              {pares ? "Resultados y método" : "Cómo se mide"}
            </button>
          )}
        </div>
        <p className="evaluacion__formato">
          El archivo se lee en tu navegador y no se envía a ningún sitio. Esta pantalla solo
          calcula: no comprueba cómo se midieron los tiempos ni quién fijó la prioridad de
          referencia. Campos de cada par: <code>caso</code>, <code>tiempo_manual_min</code>,{" "}
          <code>tiempo_sara_min</code>, <code>prioridad_sara</code>, <code>prioridad_experto</code>.
        </p>

        {errores.length > 0 && (
          <div className="evaluacion__errores" role="alert">
            <strong>No se cargó el archivo.</strong>
            <ul>{errores.map((m) => <li key={m}>{m}</li>)}</ul>
          </div>
        )}
        {!pares && <p className="secundario">Sin archivo cargado no se muestra ninguna cifra.</p>}
        {pares && <Grafico pares={pares} ejemplo={ejemplo} />}
        {pares && <TablaPares pares={pares} />}
      </main>
      <PanelLateral abierto={!panelFijo && panel} titulo="Resultados y método" alCerrar={() => setPanel(false)}>
        <div className="evaluacion-panel">
          {pares && <Cifras pares={pares} ejemplo={ejemplo} />}
          <Metodo />
        </div>
      </PanelLateral>
    </div>
  );
}

/** Las mismas descargas de la pantalla de exportación: los casos guardados. */
function Descargas() {
  const { cliente, modoDemo } = useSesionActiva();
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");

  async function descargar(formato: FormatoExportacion) {
    setOcupado(true);
    setAviso("");
    try {
      const archivo = await cliente.exportar(formato);
      const nombre = nombreArchivo(formato, modoDemo);
      guardarBlob(archivo.blob, nombre);
      setAviso(`Archivo preparado: ${nombre}`);
    } catch {
      setAviso("No se pudo exportar. Abre la exportación para ver el motivo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="evaluacion__descargas">
      <div>
        {(["csv", "json"] as const).map((f) => (
          <button key={f} type="button" className="boton boton--secundario" disabled={ocupado}
                  onClick={() => descargar(f)}>
            Exportar {f.toUpperCase()}
          </button>
        ))}
      </div>
      <Link to="/exportacion">Casos guardados (insumo): ver la exportación</Link>
      <p role="status">{aviso}</p>
    </div>
  );
}

function Cifras({ pares, ejemplo }: { pares: Par[]; ejemplo: boolean }) {
  const r = resultados(pares);
  return (
    <section aria-label={ejemplo ? "Resultados con valores de ejemplo" : "Resultados"}>
      <h2>Resultados{ejemplo && <span className="evaluacion-panel__ejemplo"> · de ejemplo</span>}</h2>
      <dl className="evaluacion-panel__cifras">
        <div><dt>Tiempo medio manual</dt><dd>{numero(r.mediaManual)} min</dd></div>
        <div><dt>Tiempo medio con SARA</dt><dd>{numero(r.mediaSara)} min</dd></div>
        <div>
          <dt>{r.reduccion >= 0 ? "Reducción de la media" : "Aumento de la media"}</dt>
          <dd>{r.reduccion > 0 ? "−" : r.reduccion < 0 ? "+" : ""}{numero(Math.abs(r.reduccion))} %</dd>
        </div>
        <div><dt>Coincidencias de prioridad</dt><dd>{r.coincidencias} de {r.total}</dd></div>
      </dl>
    </section>
  );
}

function Metodo() {
  return (
    <>
      <section aria-labelledby="e-mide">
        <h2 id="e-mide">Cómo se mide</h2>
        <dl className="evaluacion-panel__mide">
          <div><dt>t₀</dt><dd>SARA investiga la alerta (no es la hora en que se generó).</dd></div>
          <div><dt>t₁</dt><dd>El analista registra su primera decisión.</dd></div>
          <div><dt>Manual</dt><dd>[PENDIENTE autor] El procedimiento manual aún no está documentado.</dd></div>
        </dl>
      </section>
      <section aria-labelledby="e-pauta">
        <h2 id="e-pauta">Pauta</h2>
        <p className="evaluacion-panel__pauta">
          La pauta de referencia debe quedar fijada antes de ver los resultados, para no
          adaptarla a lo que salga, y no se deriva de la matriz de SARA.
        </p>
      </section>
    </>
  );
}

function TablaPares({ pares }: { pares: Par[] }) {
  return (
    <section className="evaluacion__pares" aria-labelledby="e-pares">
      <h2 id="e-pares">Pares cargados</h2>
      <table className="evaluacion__tabla apilable" aria-labelledby="e-pares">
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
    </section>
  );
}
