/**
 * Registro de la decisión (RF-11). La decisión es del analista (RNF-06): nada viene
 * preseleccionado, tampoco la prioridad sugerida por SARA.
 */
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { esErrorApi } from "../../api/errores";
import {
  DECISIONES, PRIORIDADES, type Decision, type DecisionSalida, type ExpedienteSalida,
  type Prioridad,
} from "../../api/tipos";
import { useSesionActiva } from "../../sesion/sesion";
import { ETIQUETA_DECISION, fechaUtcSegundos } from "../formato";
import { altoJustificacion } from "./justificacion";

export const MIN_JUSTIFICACION = 20;
export const MAX_JUSTIFICACION = 2000;
export const AVISO_REPETIDA =
  "Ya registraste esta misma decisión. Cambia la decisión, la prioridad o la justificación " +
  "para registrar otra.";

interface Errores {
  decision?: string;
  prioridad?: string;
  justificacion?: string;
}

export function PanelDecision({ caso, alActualizar }: {
  caso: ExpedienteSalida;
  alActualizar: (caso: ExpedienteSalida) => void;
}) {
  const { cliente, analista } = useSesionActiva();
  const [decision, setDecision] = useState<Decision | null>(null);
  const [prioridad, setPrioridad] = useState<Prioridad | "">("");
  const [justificacion, setJustificacion] = useState("");
  const [errores, setErrores] = useState<Errores>({});
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const [repetida, setRepetida] = useState(false); // 409: se quita al cambiar un campo
  const [registrado, setRegistrado] = useState(false);
  const tituloConfirmacion = useRef<HTMLHeadingElement>(null);
  const avisoFallo = useRef<HTMLDivElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);
  const altoPuesto = useRef("");

  useEffect(() => {
    if (confirmando) tituloConfirmacion.current?.focus();
  }, [confirmando]);

  // El panel fijo tiene su propio desplazamiento: el aviso se trae a la vista.
  useEffect(() => {
    if ((fallo || repetida) && !confirmando) {
      avisoFallo.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [fallo, repetida, confirmando]);

  // El campo crece con el texto. Si el analista lo redimensionó a mano, se respeta.
  useLayoutEffect(() => {
    const campo = campoTexto.current;
    if (!campo) return;
    if (!justificacion) {
      campo.style.height = altoPuesto.current = "";
      return;
    }
    if (campo.style.height !== altoPuesto.current) return;
    const panel = campo.closest(".expediente__panel");
    const desplazado = panel?.scrollTop ?? 0;
    campo.style.height = "auto";
    const escala = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1;
    campo.style.height = altoPuesto.current = `${altoJustificacion(campo.scrollHeight, escala)}px`;
    if (panel) panel.scrollTop = desplazado;
  }, [justificacion]);

  const texto = justificacion.trim();

  function cambiar(accion: () => void) {
    accion();
    setConfirmando(false);
    setFallo(null);
    setRepetida(false);
    setRegistrado(false);
  }

  function revisar(e: FormEvent) {
    e.preventDefault();
    const nuevos: Errores = {};
    if (!decision) nuevos.decision = "Elige una decisión";
    if (!prioridad) nuevos.prioridad = "Elige una prioridad";
    if (texto.length < MIN_JUSTIFICACION) {
      nuevos.justificacion = `La justificación debe tener al menos ${MIN_JUSTIFICACION} caracteres`;
    }
    setErrores(nuevos);
    setFallo(null);
    setRegistrado(false);
    setConfirmando(Object.keys(nuevos).length === 0);
  }

  async function enviar() {
    if (!decision || !prioridad) return;
    setEnviando(true);
    setFallo(null);
    setRepetida(false);
    try {
      const actualizado = await cliente.decidir(caso.id, {
        decision, justificacion: texto, prioridad_considerada: prioridad, analista,
      });
      alActualizar(actualizado);
      setDecision(null);
      setPrioridad("");
      setJustificacion("");
      setRegistrado(true);
    } catch (err) {
      if (esErrorApi(err) && err.tipo === "decision_repetida") {
        setRepetida(true);
        // El historial en pantalla puede estar atrasado: se vuelve a leer.
        await cliente.obtenerCaso(caso.id).then(alActualizar).catch(() => undefined);
      } else {
        setFallo(mensaje(err));
      }
    } finally {
      setEnviando(false);
      setConfirmando(false);
    }
  }

  return (
    <>
      <section className="decision" aria-labelledby="s-decision">
        <h2 id="s-decision">Decisión del analista</h2>
        <p className="expediente__ayuda secundario">
          SARA sugiere; el analista decide. SARA no bloquea ni aísla equipos.
        </p>
        <form onSubmit={revisar} noValidate>
          <fieldset disabled={enviando} aria-describedby={errores.decision ? "e-decision" : undefined}
                    className={errores.decision ? "decision__grupo--falta" : undefined}>
            <legend className="etiqueta">Decisión</legend>
            {DECISIONES.map((d) => (
              <label key={d} className="decision__opcion">
                <input type="radio" name="decision" value={d} checked={decision === d}
                       onChange={() => cambiar(() => setDecision(d))} />
                <span>{ETIQUETA_DECISION[d]}</span>
              </label>
            ))}
          </fieldset>
          {errores.decision && <p id="e-decision" role="alert" className="decision__error">{errores.decision}</p>}

          <div className="campo">
            <label htmlFor="d-prioridad" className="etiqueta">Prioridad considerada por ti</label>
            <select id="d-prioridad" value={prioridad} disabled={enviando}
                    aria-invalid={Boolean(errores.prioridad)}
                    aria-describedby={errores.prioridad ? "e-prioridad" : undefined}
                    onChange={(e) => cambiar(() => setPrioridad(e.target.value as Prioridad | ""))}>
              <option value="">Elige una prioridad…</option>
              {PRIORIDADES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
            {errores.prioridad && <p id="e-prioridad" role="alert" className="decision__error">{errores.prioridad}</p>}
          </div>

          <div className="campo">
            <label htmlFor="d-just" className="etiqueta">Justificación (obligatoria)</label>
            <textarea id="d-just" ref={campoTexto} rows={6} maxLength={MAX_JUSTIFICACION}
                      value={justificacion}
                      disabled={enviando} aria-invalid={Boolean(errores.justificacion)}
                      aria-describedby={errores.justificacion ? "a-just e-just" : "a-just"}
                      onChange={(e) => cambiar(() => setJustificacion(e.target.value))} />
            <span id="a-just" className="decision__ayuda mono">
              {texto.length} / {MAX_JUSTIFICACION} · mínimo {MIN_JUSTIFICACION}
            </span>
            {errores.justificacion && <p id="e-just" role="alert" className="decision__error">{errores.justificacion}</p>}
          </div>

          <p className="decision__ayuda decision__analista">
            Se registrará como analista: <strong className="mono">{analista}</strong>
          </p>

          {/* Junto al botón; lo escrito en el formulario no se borra. */}
          {(repetida || fallo) && (
            <div ref={avisoFallo} role="alert"
                 className={repetida ? "decision__repetida" : "decision__fallo"}>
              {repetida && <span className="decision__icono" aria-hidden="true">!</span>}
              <span>{repetida ? AVISO_REPETIDA : fallo}</span>
            </div>
          )}

          {!confirmando && (
            <button className="boton decision__boton" type="submit" disabled={enviando}>
              Revisar y registrar
            </button>
          )}
        </form>

        {confirmando && decision && prioridad && (
          <div className="decision__confirmar" role="group" aria-labelledby="t-confirmar">
            <h3 id="t-confirmar" ref={tituloConfirmacion} tabIndex={-1}>
              ¿Registrar esta decisión?
            </h3>
            <dl>
              <dt>Decisión</dt><dd>{ETIQUETA_DECISION[decision]}</dd>
              <dt>Prioridad considerada</dt><dd>{prioridad}</dd>
              <dt>Analista</dt><dd className="mono">{analista}</dd>
              <dt>Justificación</dt><dd className="decision__cita">{texto}</dd>
            </dl>
            <p className="decision__ayuda">El registro queda en el historial y no se puede borrar desde aquí.</p>
            <div className="decision__acciones">
              <button className="boton" type="button" onClick={enviar} disabled={enviando}>
                {enviando ? "Registrando…" : "Confirmar y registrar"}
              </button>
              <button className="boton boton--secundario" type="button" disabled={enviando}
                      onClick={() => setConfirmando(false)}>
                Volver a editar
              </button>
            </div>
          </div>
        )}

        {registrado && (
          <div className="decision__registrado" role="status">
            <div className="decision__sello">Registrado</div>
            <p className="decision__ayuda">t1 queda fijado con la primera decisión y no se sobrescribe.</p>
          </div>
        )}
      </section>
      <Historial decisiones={caso.decisiones} />
    </>
  );
}

function Historial({ decisiones }: { decisiones: DecisionSalida[] }) {
  return (
    <section aria-labelledby="s-historial">
      <h2 id="s-historial">Historial de decisiones</h2>
      {decisiones.length === 0 ? (
        <p className="no-disponible">Sin decisiones todavía.</p>
      ) : (
        <ol className="historial">
          {[...decisiones]
            .sort((a, b) => Date.parse(a.registrada_en) - Date.parse(b.registrada_en))
            .map((d, i) => (
              <li key={`${d.registrada_en}-${i}`}>
                <div className="mono historial__fecha">
                  {fechaUtcSegundos(d.registrada_en)}{i === 0 && " · primera (t1)"}
                </div>
                <div><strong>{ETIQUETA_DECISION[d.decision] ?? d.decision}</strong> · prioridad
                  considerada: {d.prioridad_considerada}</div>
                <div className="secundario">
                  Analista: <span className="mono">{d.analista ?? "dato no disponible"}</span>
                </div>
                <p>{d.justificacion}</p>
              </li>
            ))}
        </ol>
      )}
    </section>
  );
}

function mensaje(err: unknown): string {
  if (!esErrorApi(err)) return "No se pudo registrar la decisión.";
  switch (err.tipo) {
    case "no_autorizado":
      return "Tu clave dejó de ser válida. Sal y vuelve a entrar.";
    case "red":
      return "No hubo respuesta del servidor: no se sabe si la decisión quedó registrada. Recarga el expediente y revisa el historial antes de repetirla.";
    default:
      return err.message;
  }
}
