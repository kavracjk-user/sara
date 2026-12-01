/** KPIs, casos por hora y casos por equipo. Todo sale de los casos cargados. */
import type { ListaCasos } from "../../api/tipos";
import type { Detalle } from "../../datos/detalles";
import { duracion, porEquipo, porHora, resumenKpis, sinCatalogar, tiempoMedioADecision } from "./metricas";

export function Kpis({ lista, filtrado, detalles }: {
  lista: ListaCasos;
  filtrado: boolean;
  detalles: ReadonlyMap<string, Detalle>;
}) {
  const n = resumenKpis(lista.casos);
  const tiempo = tiempoMedioADecision(lista.casos);
  const sin = sinCatalogar(lista.casos, detalles);
  const parcial = lista.total > lista.casos.length;
  return (
    <section className="contadores" aria-label="Contadores de casos" data-recorrido="contadores">
      <dl>
        <div><dt>Pendientes de decisión</dt><dd>{n.pendientes}</dd></div>
        <div><dt>Alta pendientes</dt><dd>{n.altaPendientes}</dd></div>
        <div><dt>Con decisión</dt><dd>{n.conDecision}</dd></div>
        <div>
          <dt>Tiempo a decisión</dt>
          <dd>{tiempo ? duracion(tiempo.minutos) : "—"}</dd>
          <dd className="contadores__nota">
            {tiempo ? `media t1 − t0 de ${tiempo.casos}` : "sin decisiones"}
          </dd>
        </div>
        <div>
          <dt>Sin catalogar</dt>
          <dd>{sin.pendientes === lista.casos.length && lista.casos.length > 0 ? "—" : sin.total}</dd>
          <dd className="contadores__nota">
            {sin.pendientes > 0 ? `faltan ${sin.pendientes} expedientes` : "activo fuera del catálogo"}
          </dd>
        </div>
      </dl>
      <p>
        Calculados con {lista.casos.length} casos cargados
        {filtrado ? ", con los filtros puestos" : ""}
        {parcial ? ` (de ${lista.total}; faltan los de otras páginas)` : ""}.
      </p>
    </section>
  );
}

const ALTO = 72;

export function Graficos({ lista }: { lista: ListaCasos }) {
  const horas = porHora(lista.casos);
  const equipos = porEquipo(lista.casos);
  const maxHora = Math.max(1, ...horas.map((h) => h.total));
  const maxEquipo = Math.max(1, ...equipos.map((e) => e.total));
  if (lista.casos.length === 0) return null;
  const descripcion = horas
    .map((h) => `${h.clave.replace("T", " ")} h: ${h.total} casos, ${h.alta} en Alta`).join("; ");
  return (
    <div className="graficos">
      <figure className="grafico">
        <figcaption>Casos por hora de investigación (UTC) · en rojo, la parte Alta</figcaption>
        <svg viewBox={`0 0 ${Math.max(horas.length, 12) * 14} ${ALTO}`} preserveAspectRatio="none"
             role="img" aria-label={descripcion || "Sin datos"}>
          {horas.map((h, i) => {
            const alto = (h.total / maxHora) * (ALTO - 2);
            const altoAlta = (h.alta / maxHora) * (ALTO - 2);
            return (
              <g key={h.clave}>
                <rect className="barra" x={i * 14 + 2} y={ALTO - alto} width={10} height={alto - altoAlta} />
                {h.alta > 0 && (
                  <rect className="barra barra--alta" x={i * 14 + 2} y={ALTO - altoAlta} width={10} height={altoAlta} />
                )}
              </g>
            );
          })}
        </svg>
        <p className="grafico__eje mono">
          <span>{horas[0]?.clave.slice(5).replace("T", " ")} h</span>
          <span>{horas.at(-1)?.clave.slice(5).replace("T", " ")} h</span>
        </p>
      </figure>
      <figure className="grafico">
        <figcaption>Casos por equipo</figcaption>
        <ul className="equipos">
          {equipos.map((e) => (
            <li key={e.equipo}>
              <span>{e.equipo}</span>
              <span className="equipos__pista" aria-hidden="true">
                <span style={{ width: `${(e.total / maxEquipo) * 100}%` }} />
              </span>
              <span className="mono">{e.total}</span>
            </li>
          ))}
        </ul>
      </figure>
    </div>
  );
}
