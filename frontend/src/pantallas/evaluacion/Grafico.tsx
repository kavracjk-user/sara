/** Gráfico de puntos por par. En HTML con posiciones en %: se estira sin encoger la letra. */
import type { Par } from "./calculo";

const numero = (n: number) => n.toLocaleString("es-BO", { maximumFractionDigits: 1 });
const PASOS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000];

/** Marcas del eje: pasos redondos (de 10 en 10 en la escala habitual) hasta cubrir el
 * mayor tiempo medido. */
export function marcas(maximo: number): number[] {
  const paso = maximo > 20 && maximo <= 60 ? 10
    : PASOS.find((p) => maximo / p <= 6) ?? Math.ceil(maximo / 6);
  const total = Math.max(1, Math.ceil(maximo / paso));
  return Array.from({ length: total + 1 }, (_, i) => i * paso);
}

export function Grafico({ pares, ejemplo }: { pares: readonly Par[]; ejemplo: boolean }) {
  const ticks = marcas(Math.max(...pares.flatMap((p) => [p.tiempo_manual_min, p.tiempo_sara_min])));
  const fin = ticks[ticks.length - 1] as number;
  const pct = (m: number) => `${(m / fin) * 100}%`;
  const descripcion = pares
    .map((p) => `${p.caso}: manual ${p.tiempo_manual_min}, SARA ${p.tiempo_sara_min} minutos`)
    .join("; ");
  return (
    <figure className="puntos">
      <figcaption>
        <span><i className="puntos__marca puntos__marca--manual" aria-hidden="true" />Investigación manual</span>
        <span><i className="puntos__marca puntos__marca--sara" aria-hidden="true" />Con SARA</span>
        {ejemplo && <span className="puntos__ejemplo">VALORES DE EJEMPLO</span>}
      </figcaption>
      <div role="img" aria-label={descripcion}>
        <div className="puntos__filas">
          {pares.map((p) => {
            // El rótulo del menor va a la izquierda de su punto y el del mayor, a la derecha.
            const saraMenor = p.tiempo_sara_min <= p.tiempo_manual_min;
            const menor = Math.min(p.tiempo_manual_min, p.tiempo_sara_min);
            const mayor = Math.max(p.tiempo_manual_min, p.tiempo_sara_min);
            return (
              <div key={p.caso} className="puntos__fila" data-par={p.caso}>
                <span className="puntos__caso" title={p.caso}>{p.caso}</span>
                <span className="puntos__pista">
                  {ticks.map((t) => <i key={t} className="puntos__guia" style={{ left: pct(t) }} />)}
                  <i className="puntos__union" style={{ left: pct(menor), width: pct(mayor - menor) }} />
                  <i className="puntos__punto puntos__marca--manual" style={{ left: pct(p.tiempo_manual_min) }} />
                  <i className="puntos__punto puntos__marca--sara" style={{ left: pct(p.tiempo_sara_min) }} />
                  <span className={`puntos__valor puntos__valor--menor${saraMenor ? " puntos__valor--sara" : ""}`}
                        style={{ left: pct(menor) }}>
                    {numero(menor)} min
                  </span>
                  <span className={`puntos__valor puntos__valor--mayor${saraMenor ? "" : " puntos__valor--sara"}`}
                        style={{ left: pct(mayor) }}>
                    {numero(mayor)} min
                  </span>
                </span>
              </div>
            );
          })}
        </div>
        <div className="puntos__fila puntos__eje">
          <span />
          <span className="puntos__pista">
            {ticks.map((t) => <span key={t} style={{ left: pct(t) }}>{t} min</span>)}
          </span>
        </div>
      </div>
    </figure>
  );
}
