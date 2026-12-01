import { CLASE_PRIORIDAD, radioDe, type Equipo, type Externa } from "./modeloMapa";

const ANCHO = 640;
const ALTO = 460;
const CX = ANCHO / 2;
const CY = ALTO / 2;

function posicion(i: number, total: number) {
  const angulo = (i / Math.max(1, total)) * 2 * Math.PI - Math.PI / 2;
  return { x: CX + Math.cos(angulo) * 170, y: CY + Math.sin(angulo) * 140, angulo };
}

export function Mapa({ equipos, externas }: { equipos: Equipo[]; externas: Externa[] }) {
  const sitios = new Map(equipos.map((e, i) => [e.nombre, posicion(i, equipos.length)]));
  const descripcion = equipos
    .map((e) => `${e.nombre}: ${e.casos} casos, prioridad máxima ${e.maxima ?? "sin sugerencia"}`)
    .join("; ");
  return (
    <svg className="mapa" viewBox={`0 0 ${ANCHO} ${ALTO}`} role="img"
         aria-label={`Mapa de equipos. ${descripcion || "Sin casos."}`}>
      {equipos.map((e) => {
        const p = sitios.get(e.nombre) as { x: number; y: number };
        return <line key={e.nombre} className="mapa__linea" x1={CX} y1={CY} x2={p.x} y2={p.y} />;
      })}
      {externas.map((x, i) => {
        const destino = sitios.get(x.equipos[0] ?? "");
        // Las IP externas van en las esquinas y los lados, fuera del anillo de equipos.
        const izquierda = i % 2 === 0;
        const origen = { x: izquierda ? 62 : ANCHO - 62, y: 26 + Math.floor(i / 2) * 22 + (i > 3 ? 360 : 0) };
        return (
          <g key={x.ip}>
            {x.equipos.map((nombre) => {
              const p = sitios.get(nombre) ?? destino;
              if (!p) return null;
              const control = { x: (origen.x + p.x) / 2, y: Math.min(origen.y, p.y) - 40 };
              return (
                <path key={nombre} className="mapa__arco"
                      d={`M ${origen.x} ${origen.y} Q ${control.x} ${control.y} ${p.x} ${p.y}`} />
              );
            })}
            <text className="mapa__ip" x={origen.x} y={origen.y - 6} textAnchor="middle">{x.ip}</text>
          </g>
        );
      })}
      <g>
        <circle className="mapa__centro" cx={CX} cy={CY} r={34} />
        <text className="mapa__nombre" x={CX} y={CY + 4} textAnchor="middle">Wazuh</text>
      </g>
      {equipos.map((e) => {
        const p = sitios.get(e.nombre) as { x: number; y: number };
        const r = radioDe(e.casos);
        const abajo = p.y >= CY;
        return (
          <g key={e.nombre} data-equipo={e.nombre} data-prioridad={e.maxima ?? ""}>
            <circle className={`mapa__equipo mapa__equipo--${CLASE_PRIORIDAD[e.maxima ?? ""] ?? "sin"}`}
                    cx={p.x} cy={p.y} r={r} />
            <text className="mapa__cuenta" x={p.x} y={p.y + 4} textAnchor="middle">{e.casos}</text>
            <text className="mapa__nombre" x={p.x} y={abajo ? p.y + r + 16 : p.y - r - 8}
                  textAnchor="middle">{e.nombre}</text>
          </g>
        );
      })}
    </svg>
  );
}
