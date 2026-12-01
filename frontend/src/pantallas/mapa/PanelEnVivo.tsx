/** Panel derecho de «En vivo»: tres cifras y los últimos casos cargados. */
import { Link } from "react-router-dom";
import { numeroDeCaso } from "../../api/lectura";
import type { ListaCasos, ResumenCaso } from "../../api/tipos";
import { leido, type Detalle } from "../../datos/detalles";
import { hace } from "../casos/metricas";
import { textoValor } from "../expediente/modelo";
import { ETIQUETA_TIPO, fechaUtcSegundos } from "../formato";
import { CLASE_PRIORIDAD } from "./modeloMapa";

export const ULTIMOS_VISIBLES = 6;

/** «AAAA-M-D» del día de una hora, en la zona horaria del navegador. */
function diaLocal(instante: number): string {
  const d = new Date(instante);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/**
 * Casos cargados cuya investigación (t0) cae en el día de hoy, **en hora local del
 * navegador** (la API da t0 en UTC; aquí se pasa al día local). Un t0 ilegible no cuenta.
 */
export function deHoy(casos: readonly ResumenCaso[], ahora: number): number {
  const hoy = diaLocal(ahora);
  return casos.filter((c) => {
    const t = Date.parse(c.t0);
    return !Number.isNaN(t) && diaLocal(t) === hoy;
  }).length;
}

export function PanelEnVivo({ lista, detalles, ahora, esNuevo }: {
  lista: ListaCasos | null;
  detalles: ReadonlyMap<string, Detalle>;
  ahora: number;
  esNuevo: (id: string) => boolean;
}) {
  const casos = lista?.casos ?? [];
  const ultimos = [...casos]
    .sort((a, b) => (Date.parse(b.t0) || 0) - (Date.parse(a.t0) || 0))
    .slice(0, ULTIMOS_VISIBLES);
  const cifra = (n: number) => (lista ? n : "—");
  return (
    <div className="vivo-panel">
      <h2 className="vivo-panel__titulo">Hace un momento</h2>
      <dl className="vivo-panel__cifras">
        <div><dt>Pendientes</dt><dd>{cifra(casos.filter((c) => !c.tiene_decision).length)}</dd></div>
        <div className="vivo-panel__alta">
          <dt>Alta</dt><dd>{cifra(casos.filter((c) => c.prioridad_sugerida === "Alta").length)}</dd>
        </div>
        <div><dt title="Casos investigados hoy, en la hora local del navegador">Hoy</dt><dd>{cifra(deHoy(casos, ahora))}</dd></div>
      </dl>
      <section aria-labelledby="s-ultimos">
        <h3 id="s-ultimos" className="vivo-panel__subtitulo">Últimos casos</h3>
        {lista && casos.length === 0 && <p className="secundario">Todavía no hay casos.</p>}
        <ol className="ultimos">
          {ultimos.map((c) => {
            const titulo = leido(detalles.get(c.id))?.alerta.regla_descripcion
              ?? ETIQUETA_TIPO[c.tipo_alerta] ?? c.tipo_alerta;
            const nuevo = esNuevo(c.id);
            const prioridad = c.prioridad_sugerida ?? "Sin prioridad sugerida";
            return (
              <li key={c.id} className={nuevo ? "lista__fila--nueva" : undefined}>
                <span className={`punto punto--${CLASE_PRIORIDAD[c.prioridad_sugerida ?? ""] ?? "sin"}`}
                      role="img" aria-label={`Prioridad sugerida: ${prioridad}`} title={prioridad} />
                <span className="ultimos__texto">
                  <Link to={"/casos/" + encodeURIComponent(c.id)}>
                    <span className="mono">{numeroDeCaso(c) ?? "Sin número"}</span> · {titulo}
                  </Link>
                  <span className="ultimos__detalle">
                    {textoValor(c.agente_nombre)} · regla <span className="mono">{c.regla_id ?? "—"}</span>
                    {c.prioridad_sugerida === "Información insuficiente" && " · información insuficiente"}
                    {nuevo && <span className="marca-nuevo">NUEVO</span>}
                  </span>
                </span>
                <time className="ultimos__hora" dateTime={c.t0} title={fechaUtcSegundos(c.t0)}>
                  {hace(c.t0, ahora)}
                </time>
              </li>
            );
          })}
        </ol>
      </section>
      <Link className="vivo-panel__todos" to="/casos">
        {lista ? `Ver los ${lista.total} casos →` : "Ver todos los casos →"}
      </Link>
    </div>
  );
}
