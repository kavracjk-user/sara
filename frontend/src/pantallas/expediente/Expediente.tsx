import { useCallback, useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";
import { Link, useLocation, useParams } from "react-router-dom";
import { esErrorApi } from "../../api/errores";
import { numeroDeCaso } from "../../api/lectura";
import type { ExpedienteSalida } from "../../api/tipos";
import { revisarExpediente } from "../../api/contrato";
import { AvisoContrato } from "../../componentes/AvisoContrato";
import { SelloPrioridad } from "../../componentes/SelloPrioridad";
import { useVistas } from "../../datos/vistas";
import { useSesionActiva } from "../../sesion/sesion";
import { ETIQUETA_TIPO, fechaUtcSegundos } from "../formato";
import { guardarBlob } from "../exportacion/archivo";
import { Indicadores, LineaDeTiempo } from "./Cronologia";
import { PanelDecision } from "./Decision";
import { textoValor } from "./modelo";
import { AlertaOriginal, Evidencias, Relacionadas } from "./Evidencias";
import { Pasos } from "./Pasos";
import { enPalabrasSimples } from "./reglas";
import { RutaCaso } from "./RutaCaso";
import { SugerenciaPrioridad } from "./SugerenciaPrioridad";
import "./expediente.css";
import "./animacion.css";
import "./ruta.css";
import "./impresion.css";

export function RutaExpediente() {
  const { id = "" } = useParams();
  // key: al cambiar de caso se descarta todo el estado de la pantalla anterior.
  return <Expediente key={id} id={id} />;
}

type Carga =
  | { estado: "cargando" }
  | { estado: "no_encontrado" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; caso: ExpedienteSalida };

function Expediente({ id }: { id: string }) {
  const { cliente, modoDemo } = useSesionActiva();
  const aviso = (useLocation().state as { aviso?: string } | null)?.aviso;
  const [carga, setCarga] = useState<Carga>({ estado: "cargando" });
  const [intento, setIntento] = useState(0);
  const { recordarCaso, marcarLectura } = useVistas();

  useEffect(() => {
    let vigente = true;
    cliente.obtenerCaso(id)
      .then((caso) => {
        if (!vigente) return;
        recordarCaso(caso.id);
        marcarLectura();
        setCarga({ estado: "listo", caso });
      })
      .catch((err: unknown) => vigente && setCarga(cargaDeError(err)));
    return () => {
      vigente = false;
    };
  }, [cliente, id, intento, recordarCaso, marcarLectura]);

  const reintentar = useCallback(() => {
    setCarga({ estado: "cargando" });
    setIntento((i) => i + 1);
  }, []);

  return (
    <main className="pagina pagina--expediente" id="contenido" tabIndex={-1}>
      {carga.estado !== "listo" && <Volver />}
      {aviso && <p role="status" className="expediente__aviso">{aviso}</p>}
      {carga.estado === "cargando" && <div className="aviso" role="status">Abriendo el expediente…</div>}
      {carga.estado === "no_encontrado" && (
        <div className="aviso aviso--error" role="alert">
          No existe un expediente con ese id.
          <p>Revisa el enlace o <Link to="/casos">vuelve a la lista de casos</Link>.</p>
        </div>
      )}
      {carga.estado === "error" && (
        <div className="aviso aviso--error" role="alert">
          No se pudo abrir el expediente.
          <p>{carga.mensaje}</p>
          <button className="boton boton--secundario" type="button" onClick={reintentar}>Reintentar</button>
        </div>
      )}
      {carga.estado === "listo" && (
        <>
          {modoDemo && (
            <p className="solo-impresion impresion__aviso">DATOS FICTICIOS DE DEMOSTRACIÓN</p>
          )}
          <AvisoContrato faltan={revisarExpediente(carga.caso)} />
          <Hoja modoDemo={modoDemo} caso={carga.caso} alActualizar={(caso) => setCarga({ estado: "listo", caso })} />
          <PieImpresion caso={carga.caso} modoDemo={modoDemo} />
        </>
      )}
    </main>
  );
}

/** El caso tal como lo entrega la API, descargado desde memoria (sin pedir nada más). */
export function exportarCaso(caso: ExpedienteSalida, modoDemo: boolean) {
  const nombre = `sara_${modoDemo ? "DEMO-FICTICIO_" : ""}caso_${numeroDeCaso(caso) ?? caso.id}.json`;
  guardarBlob(new Blob([JSON.stringify(caso, null, 2) + "\n"], { type: "application/json" }), nombre);
}

function Hoja({ caso, alActualizar, modoDemo }: {
  caso: ExpedienteSalida;
  modoDemo: boolean;
  alActualizar: (caso: ExpedienteSalida) => void;
}) {
  const a = caso.alerta;
  const numero = numeroDeCaso(caso);
  const estadoRevision = caso.decisiones.length ? "con decisión" : "pendiente de decisión";
  return (
    <article aria-label={numero ? `Expediente ${numero}` : "Expediente sin número de caso"}
             className="expediente">
      <RutaCaso caso={caso} />
      <p className="expediente__saltar">
        <a href="#panel-decision" onClick={irAlPanel}>Ir al resumen y la decisión</a>
      </p>
      <div className="expediente__rejilla">
        <div className="expediente__documento">
          {/* Pestaña y acciones en una sola fila: así el panel de decisión empieza más arriba. */}
          <div className="expediente__barra">
            <div className="expediente__pestana">
              {numero ? `Caso ${numero}` : "Caso sin número"} · {estadoRevision}
            </div>
            <Volver />
            <button type="button" className="boton boton--secundario no-imprimir"
                    onClick={() => window.print()}>
              Imprimir expediente
            </button>
            <button type="button" className="boton boton--secundario no-imprimir"
                    onClick={() => exportarCaso(caso, modoDemo)}>
              Exportar JSON
            </button>
          </div>
          <div className="expediente__hoja">
            <header className="expediente__encabezado">
              <div className="expediente__titulo">
                <div className="etiqueta">
                  {numero
                    ? <>Expediente N.º <span className="mono">{numero}</span></>
                    : "Expediente sin número de caso"} ·{" "}
                  {ETIQUETA_TIPO[a.tipo_alerta] ?? a.tipo_alerta}
                </div>
                <h1>{a.regla_descripcion ?? "Alerta sin descripción"}</h1>
                {enPalabrasSimples(a.regla_id) && (
                  <p className="expediente__simple">
                    <strong>En palabras simples:</strong> {enPalabrasSimples(a.regla_id)}
                  </p>
                )}
                <dl className="expediente__resumen">
                  <div>
                    <dt>Regla de Wazuh</dt>
                    <dd className="mono">{a.regla_id ?? "—"} · nivel {a.regla_nivel ?? "no disponible"}</dd>
                  </div>
                  <div>
                    <dt>Activo</dt>
                    <dd>{textoValor(a.agente_nombre)}</dd>
                  </div>
                  <div>
                    <dt>Criticidad del activo</dt>
                    <dd>{caso.prioridad?.importancia ?? "No disponible"}</dd>
                  </div>
                  <div>
                    <dt>Alerta generada</dt>
                    <dd className="mono">{fechaUtcSegundos(a.marca_tiempo)}</dd>
                  </div>
                  <div>
                    <dt>Investigada por SARA</dt>
                    <dd className="mono">{fechaUtcSegundos(caso.t0)}</dd>
                  </div>
                </dl>
              </div>
              <div className="expediente__sello">
                <SelloPrioridad nivel={caso.prioridad?.nivel ?? null} />
                <div className="etiqueta">Prioridad sugerida por SARA</div>
              </div>
            </header>

            <div className="expediente__secciones">
              <LineaDeTiempo caso={caso} />
              <SugerenciaPrioridad caso={caso} />
              <AlertaOriginal caso={caso} />
              <Evidencias caso={caso} />
              <Pasos caso={caso} />
              <Indicadores caso={caso} />
              <Relacionadas caso={caso} />
            </div>
          </div>
        </div>

        <aside className="expediente__panel" id="panel-decision" tabIndex={-1}
               aria-label="Resumen y decisión" data-recorrido="panel-decision">
          <Resumen caso={caso} estado={estadoRevision} />
          <PanelDecision caso={caso} alActualizar={alActualizar} />
        </aside>
      </div>
    </article>
  );
}

/** Resumen del panel. En tinta a propósito: el sello rojo está una sola vez, en el título. */
function Resumen({ caso, estado }: { caso: ExpedienteSalida; estado: string }) {
  const nivel = caso.prioridad?.nivel ?? null;
  const clase = nivel === "Información insuficiente"
    ? "resumen__nivel resumen__nivel--insuficiente" : "resumen__nivel";
  return (
    <section className="resumen" aria-labelledby="s-resumen">
      <h2 id="s-resumen" className="visualmente-oculto">Resumen del caso</h2>
      <div className="mono resumen__caso">{numeroDeCaso(caso) ?? "Sin número de caso"}</div>
      <dl>
        <div>
          <dt>Sugerencia de SARA</dt>
          <dd><span className={clase}>{nivel ?? "Sin sugerencia"}</span></dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{estado.charAt(0).toUpperCase() + estado.slice(1)}</dd>
        </div>
      </dl>
    </section>
  );
}

function irAlPanel(e: MouseEvent) {
  e.preventDefault();
  const panel = document.getElementById("panel-decision");
  panel?.scrollIntoView?.({ block: "start" });
  panel?.focus();
}

function Volver() {
  return <p className="expediente__volver"><Link to="/casos">← Volver a la lista de casos</Link></p>;
}

/** Pie del papel: número de caso y fecha de impresión. */
function PieImpresion({ caso, modoDemo }: { caso: ExpedienteSalida; modoDemo: boolean }) {
  const [fecha, setFecha] = useState(() => new Date().toISOString());
  // La fecha es la del momento de imprimir, no la de apertura de la pantalla.
  useEffect(() => {
    const actualizar = () => flushSync(() => setFecha(new Date().toISOString()));
    window.addEventListener("beforeprint", actualizar);
    return () => window.removeEventListener("beforeprint", actualizar);
  }, []);
  return (
    <footer className="solo-impresion impresion__pie">
      SARA · Caso {numeroDeCaso(caso) ?? `sin número (alerta ${caso.id})`} · impreso el{" "}
      {fechaUtcSegundos(fecha)}
      {modoDemo && " · datos ficticios de demostración"}
    </footer>
  );
}

function cargaDeError(err: unknown): Carga {
  if (esErrorApi(err)) {
    // Un id con formato inválido tampoco corresponde a ningún expediente.
    if (err.tipo === "no_encontrado" || err.tipo === "datos_invalidos") return { estado: "no_encontrado" };
    if (err.tipo === "no_autorizado") {
      return { estado: "error", mensaje: "Tu clave dejó de ser válida. Sal y vuelve a entrar." };
    }
    return { estado: "error", mensaje: err.message };
  }
  return { estado: "error", mensaje: "Error inesperado al leer el expediente." };
}
