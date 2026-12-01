import { useCallback, useEffect, useState } from "react";
import { revisarFilas } from "../../api/contrato";
import { esErrorApi } from "../../api/errores";
import { numeroDeCaso } from "../../api/lectura";
import type { FilaExportacion, FormatoExportacion } from "../../api/tipos";
import { AvisoContrato } from "../../componentes/AvisoContrato";
import { useSesionActiva } from "../../sesion/sesion";
import { ETIQUETA_DECISION, ETIQUETA_TIPO, fechaUtcSegundos } from "../formato";
import { guardarBlob, nombreArchivo } from "./archivo";
import "./exportacion.css";

const FORMATOS: FormatoExportacion[] = ["csv", "json"];
const LINEAS_VISTA = 8;

type Carga =
  | { estado: "cargando" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; filas: FilaExportacion[]; texto: Record<FormatoExportacion, string> };

export function Exportacion() {
  const { cliente, modoDemo } = useSesionActiva();
  const [formato, setFormato] = useState<FormatoExportacion>("csv");
  const [carga, setCarga] = useState<Carga>({ estado: "cargando" });
  const [intento, setIntento] = useState(0);
  const [descargando, setDescargando] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [fallo, setFallo] = useState<string | null>(null);

  useEffect(() => {
    let vigente = true;
    Promise.all([cliente.exportar("json"), cliente.exportar("csv")])
      .then(async ([json, csv]) => {
        const textoJson = await json.blob.text();
        const filas = (JSON.parse(textoJson) as { casos: FilaExportacion[] }).casos;
        const textoCsv = await csv.blob.text();
        if (vigente) setCarga({ estado: "listo", filas, texto: { json: textoJson, csv: textoCsv } });
      })
      .catch((err: unknown) => vigente && setCarga({ estado: "error", mensaje: mensaje(err) }));
    return () => {
      vigente = false;
    };
  }, [cliente, intento]);

  const reintentar = useCallback(() => {
    setCarga({ estado: "cargando" });
    setIntento((i) => i + 1);
  }, []);

  async function descargar() {
    setDescargando(true);
    setAviso(null);
    setFallo(null);
    try {
      const archivo = await cliente.exportar(formato);   // fetch con X-API-Key
      const nombre = nombreArchivo(formato, modoDemo);
      guardarBlob(archivo.blob, nombre);
      setAviso(`Archivo preparado: ${nombre}`);
    } catch (err) {
      setFallo(mensaje(err));
    } finally {
      setDescargando(false);
    }
  }

  const filas = carga.estado === "listo" ? carga.filas : [];
  const conDecision = filas.filter((f) => f.decision !== null).length;

  return (
    <main className="pagina exportacion" id="contenido" tabIndex={-1}>
      <div>
        <p className="exportacion__antetitulo">Evaluación comparativa</p>
        <h1 className="exportacion__titulo">Exportar los casos</h1>
        <p className="exportacion__lema">
          Cada fila toma como <strong>t1</strong> la hora de la primera decisión del analista. Los
          casos sin decisión salen con t1 vacío. La columna <strong>t0</strong> es la hora en que SARA
          investigó la alerta, no la hora en que se generó.
        </p>
      </div>

      <p className="exportacion__insumo">
        <strong>Este archivo es el insumo de la evaluación comparativa (12 pares de casos del
        guion).</strong> Incluye <em>todos</em> los casos guardados: antes de usarlo, comprueba que
        correspondan al piloto. No contiene resultados ni conclusiones de la evaluación.
      </p>

      <AvisoContrato faltan={revisarFilas(filas)} />

      <div className="exportacion__hoja" data-recorrido="exportacion">
        {carga.estado === "listo" && (
          <dl className="exportacion__cuentas">
            <div><dt>Casos en el archivo</dt><dd className="mono">{filas.length}</dd></div>
            <div><dt>Decisiones incluidas (la primera de cada caso)</dt><dd className="mono">{conDecision}</dd></div>
            <div><dt>Casos sin decisión</dt><dd className="mono">{filas.length - conDecision}</dd></div>
          </dl>
        )}

        <div className="exportacion__acciones">
          <fieldset>
            <legend>Formato del archivo</legend>
            {FORMATOS.map((f) => (
              <label key={f} className="exportacion__formato">
                <input type="radio" name="formato" value={f} checked={formato === f}
                       onChange={() => {
                         setFormato(f);
                         setAviso(null);
                       }} />
                <span>{f.toUpperCase()}</span>
              </label>
            ))}
          </fieldset>
          <button className="boton" type="button" onClick={descargar}
                  disabled={descargando || carga.estado !== "listo"}>
            {descargando ? "Preparando…" : `Descargar archivo ${formato.toUpperCase()}`}
          </button>
        </div>
        {aviso && <p role="status" className="exportacion__aviso mono">{aviso}</p>}
        {fallo && <p role="alert" className="exportacion__fallo">{fallo}</p>}

        {carga.estado === "cargando" && <div className="aviso" role="status">Preparando la vista previa…</div>}
        {carga.estado === "error" && (
          <div className="aviso aviso--error" role="alert">
            No se pudo preparar la exportación.
            <p>{carga.mensaje}</p>
            <button className="boton boton--secundario" type="button" onClick={reintentar}>Reintentar</button>
          </div>
        )}
        {carga.estado === "listo" && filas.length === 0 && (
          <div className="aviso">
            No hay casos para exportar.
            <p>El archivo saldría solo con la cabecera.</p>
          </div>
        )}
        {carga.estado === "listo" && filas.length > 0 && (
          <div className="exportacion__tabla-caja"><TablaVista filas={filas} /></div>
        )}
        {carga.estado === "listo" && (
          <div>
            <h2 className="exportacion__subtitulo">Vista previa del archivo ({formato.toUpperCase()})</h2>
            <pre className="exportacion__vista" tabIndex={0}>{recortar(carga.texto[formato], formato)}</pre>
          </div>
        )}
        <p className="secundario exportacion__nota">
          La exportación solo lee los casos guardados. No modifica nada en Wazuh.
        </p>
      </div>
    </main>
  );
}

function TablaVista({ filas }: { filas: FilaExportacion[] }) {
  return (
    <table className="exportacion__tabla apilable">
      <caption className="visualmente-oculto">Casos incluidos en la exportación</caption>
      <thead>
        <tr>
          <th scope="col">Caso</th><th scope="col">Tipo</th><th scope="col">t0</th>
          <th scope="col">t1</th><th scope="col">Minutos</th><th scope="col">Prioridad sugerida</th>
          <th scope="col">Primera decisión</th><th scope="col">Completitud</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.id}>
            <td data-etiqueta="Caso" className="mono">{numeroDeCaso(f) ?? `Sin número (alerta ${f.id})`}</td>
            <td data-etiqueta="Tipo">{ETIQUETA_TIPO[f.tipo_alerta] ?? f.tipo_alerta}</td>
            <td data-etiqueta="t0" className="mono">{fechaUtcSegundos(f.t0)}</td>
            <td data-etiqueta="t1" className="mono">{f.t1 ? fechaUtcSegundos(f.t1) : "—"}</td>
            <td data-etiqueta="Minutos" className="mono">
              {typeof f.minutos_hasta_decision === "number" ? f.minutos_hasta_decision.toFixed(1) : "—"}
            </td>
            <td data-etiqueta="Prioridad sugerida">{f.prioridad_sugerida ?? "—"}</td>
            <td data-etiqueta="Primera decisión">
              {f.decision ? (ETIQUETA_DECISION[f.decision] ?? f.decision) : "Pendiente"}
            </td>
            <td data-etiqueta="Completitud" className="mono">{f.completitud} %</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function recortar(texto: string, formato: FormatoExportacion): string {
  let completo = texto;
  if (formato === "json") {
    try {
      completo = JSON.stringify(JSON.parse(texto), null, 2);
    } catch {
      /* se muestra tal cual */
    }
  }
  const lineas = completo.split("\n");
  const limite = formato === "json" ? LINEAS_VISTA * 3 : LINEAS_VISTA;
  return lineas.length > limite ? lineas.slice(0, limite).join("\n") + "\n…" : completo;
}

function mensaje(err: unknown): string {
  if (esErrorApi(err)) {
    if (err.tipo === "no_autorizado") return "Tu clave dejó de ser válida. Sal y vuelve a entrar.";
    return err.message;
  }
  return "Error inesperado al exportar.";
}
