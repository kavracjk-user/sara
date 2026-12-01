import { distribuir, type Marcador } from "./distribucion";
import { CLASE_PRIORIDAD, type Equipo, type Externa } from "./modeloMapa";
import { useMedida } from "./useMedida";

const alertas = (n: number) => `${n} ${n === 1 ? "alerta" : "alertas"}`;
const origenes = (n: number) => `+${n} ${n === 1 ? "origen" : "orígenes"}`;

export function Mapa({ equipos, externas, importancias }: {
  equipos: Equipo[];
  externas: Externa[];
  /** Importancia del activo según el catálogo; sin dato no se escribe nada. */
  importancias: ReadonlyMap<string, string>;
}) {
  const [ref, medida] = useMedida<HTMLDivElement>();
  const { ancho, alto, rem } = medida;
  const mapa = distribuir(equipos, externas, ancho, alto, rem);
  const descripcion = equipos
    .map((e) => `${e.nombre}: ${e.casos} casos, prioridad máxima ${e.maxima ?? "sin sugerencia"}`)
    .join("; ");
  const origen = externas.length === 0 ? ""
    : ` IP externas: ${externas.map((x) => `${x.ip} hacia ${x.equipos.join(" y ")}`).join("; ")}.`;
  return (
    <div className="mapa__figura">
      <div ref={ref} className="mapa__lienzo">
        <svg className="mapa" viewBox={`0 0 ${ancho} ${alto}`} role="img"
             aria-label={`Mapa de equipos. ${descripcion || "Sin casos."}.${origen}`}>
          {mapa.anillos.map((r) => (
            <circle key={r} className="mapa__anillo" cx={mapa.centro.x} cy={mapa.centro.y} r={r} />
          ))}
          {mapa.nodos.map((n) => (
            <line key={n.equipo.nombre} className="mapa__linea"
                  x1={mapa.centro.x} y1={mapa.centro.y} x2={n.x} y2={n.y} />
          ))}
          {mapa.marcadores.map((m) => <Origen key={m.externa.ip} m={m} rem={rem} />)}
          <circle className="mapa__centro" cx={mapa.centro.x} cy={mapa.centro.y} r={mapa.centro.r} />
          <text className="mapa__nombre" x={mapa.centro.x} y={mapa.centro.y} textAnchor="middle">Wazuh</text>
          <text className="mapa__rol" x={mapa.centro.x} y={mapa.centro.y + rem} textAnchor="middle">MANAGER</text>
          {mapa.nodos.map((n) => {
            const importancia = importancias.get(n.equipo.nombre);
            return (
              <g key={n.equipo.nombre} data-equipo={n.equipo.nombre} data-prioridad={n.equipo.maxima ?? ""}>
                <circle className={`mapa__equipo mapa__equipo--${CLASE_PRIORIDAD[n.equipo.maxima ?? ""] ?? "sin"}`}
                        cx={n.x} cy={n.y} r={n.r} />
                <text className="mapa__cuenta" x={n.x} y={n.y} textAnchor="middle"
                      dominantBaseline="central">{n.equipo.casos}</text>
                <text className="mapa__nombre" x={n.x} y={n.y + n.r + 1.15 * rem} textAnchor="middle">
                  {n.equipo.nombre}
                </text>
                {importancia && (
                  <text className="mapa__importancia" x={n.x} y={n.y + n.r + 2.1 * rem} textAnchor="middle">
                    {importancia === "No catalogado" ? "No catalogado" : `Importancia ${importancia}`}
                  </text>
                )}
              </g>
            );
          })}
          {mapa.restantes > 0 && mapa.enLista.length === 0 && (
            <text className="mapa__mas" x={0.25 * rem} y={alto - 0.5 * rem}>{origenes(mapa.restantes)}</text>
          )}
        </svg>
      </div>
      {mapa.enLista.length > 0 && (
        <ul className="mapa__origenes" aria-label="IP externas de origen">
          {mapa.enLista.map((x) => (
            <li key={x.ip} className={x.alta ? "mapa__origen--alta" : undefined}>
              <span className="mapa__ip">{x.ip}</span> → {x.equipos.join(", ")} · {alertas(x.alertas)}
            </li>
          ))}
          {mapa.restantes > 0 && <li>{origenes(mapa.restantes)}</li>}
        </ul>
      )}
    </div>
  );
}

function Origen({ m, rem }: { m: Marcador; rem: number }) {
  const ancla = m.lado === "izquierda" ? "start" : "end";
  const x = m.lado === "izquierda" ? m.x - 0.35 * rem : m.x + 0.35 * rem;
  return (
    <g className={m.externa.alta ? "mapa__externa mapa__externa--alta" : "mapa__externa"}>
      {m.arcos.map((a) => <path key={a.destino} className="mapa__arco" data-destino={a.destino} d={a.d} />)}
      <circle className="mapa__marcador" cx={m.x} cy={m.y} r={0.28 * rem} />
      <text className="mapa__ip" x={x} y={m.y + 1.5 * rem} textAnchor={ancla}>{m.externa.ip}</text>
      <text className="mapa__importancia" x={x} y={m.y + 2.5 * rem} textAnchor={ancla}>
        IP externa · {alertas(m.externa.alertas)}
        {m.sinArco.length > 0 && ` · ${m.sinArco.join(", ")}`}
      </text>
    </g>
  );
}
