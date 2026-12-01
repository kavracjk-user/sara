/** Vista «En vivo»: mapa de equipos y últimos casos. Consulta GET /casos cada pocos
 * segundos mientras está abierta y visible; no usa rutas nuevas. */
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { esErrorApi } from "../../api/errores";
import { numeroDeCaso } from "../../api/lectura";
import type { ListaCasos } from "../../api/tipos";
import { SelloPrioridad } from "../../componentes/SelloPrioridad";
import { useDetalles } from "../../datos/detalles";
import { useVistas } from "../../datos/vistas";
import { useSesionActiva } from "../../sesion/sesion";
import { DURACION_NUEVO_MS, useEnVivo } from "../envivo/estado";
import { ultimasLlegadas } from "../envivo/PanelActividad";
import { useSondeo } from "../envivo/sondeo";
import { textoValor } from "../expediente/modelo";
import { fechaUtcSegundos } from "../formato";
import { Mapa } from "./Mapa";
import { equiposDe, externasDe, ORDEN_PRIORIDAD, CLASE_PRIORIDAD } from "./modeloMapa";
import "../envivo/en-vivo.css";
import "./mapa.css";

export function VistaEnVivo() {
  const { cliente, modoDemo } = useSesionActiva();
  const { intervaloS, mostrar, llegadas } = useEnVivo();
  const { marcarLectura } = useVistas();
  const [lista, setLista] = useState<ListaCasos | null>(null);
  const [actualizado, setActualizado] = useState<number | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [fallo, setFallo] = useState<string | null>(null);
  const [parado, setParado] = useState(false);

  const pedir = useCallback(async () => {
    if (modoDemo) (cliente as { simularLlegada?: () => void }).simularLlegada?.();
    const nueva = await cliente.listarCasos({ pagina: 1, tamano: 100 });
    setLista(nueva);
    mostrar(nueva.casos);
    setActualizado(Date.now());
    setAhora(Date.now());
    setFallo(null);
    marcarLectura();
  }, [cliente, modoDemo, mostrar, marcarLectura]);

  const alFallar = useCallback((error: unknown, esperaMs: number) => {
    if (esErrorApi(error) && error.tipo === "no_autorizado") {
      setParado(true);
      setFallo("Tu clave dejó de ser válida. Sal y vuelve a entrar.");
      return;
    }
    setFallo(`No se pudo actualizar. Nuevo intento en ${Math.round(esperaMs / 1000)} s.`);
  }, []);

  useEffect(() => {
    // Primera lectura al abrir (fuera del efecto); después consulta el sondeo.
    const primera = setTimeout(() => {
      pedir().catch((e: unknown) => alFallar(e, 3000));
    }, 0);
    return () => clearTimeout(primera);
  }, [pedir, alFallar]);
  useSondeo({ activo: !parado, intervaloS, consultar: pedir, alExito: () => undefined, alFallar });
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(reloj);
  }, []);

  const casos = lista?.casos ?? [];
  const detalles = useDetalles(casos);
  const equipos = equiposDe(casos);
  const externas = externasDe(casos, detalles);
  const decididos = casos.filter((c) => c.tiene_decision).length;
  const conPrioridad = casos.filter((c) => c.prioridad_sugerida !== null).length;

  return (
    <main className="pagina pagina--ancha" id="contenido" tabIndex={-1}>
      <div className="mapa__cabeza">
        <h1>En vivo</h1>
        <p role="status" className="mapa__estado">
          {fallo ?? (actualizado === null ? "Leyendo los casos…"
            : `Actualizado hace ${Math.max(0, Math.floor((ahora - actualizado) / 1000))} s · cada ${intervaloS} s`)}
        </p>
        {modoDemo && <p className="mapa__estado">Las llegadas son simuladas: casos ficticios.</p>}
      </div>

      <ol className="flujo" aria-label="De la alerta a la decisión">
        <li><span>Alertas investigadas</span><strong>{lista ? casos.length : "—"}</strong></li>
        <li><span>SARA sugiere prioridad</span><strong>{lista ? conPrioridad : "—"}</strong></li>
        <li><span>El analista decide</span><strong>{lista ? decididos : "—"}</strong></li>
      </ol>

      <div className="mapa__rejilla">
        <section className="mapa__caja" aria-label="Equipos">
          <Mapa equipos={equipos} externas={externas} />
          <ul className="leyenda">
            {ORDEN_PRIORIDAD.map((p) => (
              <li key={p}><span className={`leyenda__punto mapa__equipo--${CLASE_PRIORIDAD[p]}`} />{p}</li>
            ))}
            <li>Tamaño: número de casos · Borde: prioridad máxima</li>
            {externas.length > 0 && <li>Arco punteado: IP de origen externa</li>}
          </ul>
        </section>
        <section className="mapa__caja" aria-labelledby="s-ultimos">
          <h2 id="s-ultimos">Últimos casos</h2>
          {lista && casos.length === 0 && <p className="secundario">Todavía no hay casos.</p>}
          <ol className="ultimos">
            {ultimasLlegadas(casos).map((c) => {
              const llegada = llegadas.get(c.id);
              const nuevo = llegada !== undefined && ahora - llegada < DURACION_NUEVO_MS;
              return (
                <li key={c.id} className={nuevo ? "lista__fila--nueva" : undefined}>
                  <SelloPrioridad nivel={c.prioridad_sugerida} />
                  <span>
                    <Link className="mono" to={"/casos/" + encodeURIComponent(c.id)}>
                      {numeroDeCaso(c) ?? "Sin número"}
                    </Link>
                    {nuevo && <span className="marca-nuevo">NUEVO</span>}
                  </span>
                  <span className="secundario">
                    regla <span className="mono">{c.regla_id ?? "—"}</span> · {textoValor(c.agente_nombre)}
                  </span>
                  <span className="secundario mono">{fechaUtcSegundos(c.t0)}</span>
                </li>
              );
            })}
          </ol>
        </section>
      </div>
    </main>
  );
}
