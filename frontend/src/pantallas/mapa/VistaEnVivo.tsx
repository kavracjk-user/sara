/** Vista «En vivo»: mapa de equipos, flujo y últimos casos. Consulta GET /casos cada
 * pocos segundos mientras está abierta y visible; no usa rutas nuevas. */
import { useCallback, useEffect, useState } from "react";
import { esErrorApi } from "../../api/errores";
import type { ListaCasos, ResumenCaso } from "../../api/tipos";
import { PanelLateral } from "../../componentes/shell/PanelLateral";
import { usePanelFijo } from "../../componentes/shell/useAnchura";
import { useDetalles } from "../../datos/detalles";
import { useVistas } from "../../datos/vistas";
import { useSesionActiva } from "../../sesion/sesion";
import { DURACION_NUEVO_MS, useEnVivo } from "../envivo/estado";
import { useSondeo } from "../envivo/sondeo";
import { Mapa } from "./Mapa";
import { PanelEnVivo } from "./PanelEnVivo";
import {
  CLASE_PRIORIDAD, equiposDe, externasDe, importanciasDe, ORDEN_PRIORIDAD,
} from "./modeloMapa";
import "../envivo/en-vivo.css";
import "./mapa.css";

export function VistaEnVivo() {
  const { cliente, modoDemo } = useSesionActiva();
  const { intervaloS, mostrar, llegadas } = useEnVivo();
  const { marcarLectura } = useVistas();
  const panelFijo = usePanelFijo();
  const [panel, setPanel] = useState(false);
  const [lista, setLista] = useState<ListaCasos | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const [fallo, setFallo] = useState<string | null>(null);
  const [parado, setParado] = useState(false);

  const pedir = useCallback(async () => {
    if (modoDemo) (cliente as { simularLlegada?: () => void }).simularLlegada?.();
    const nueva = await cliente.listarCasos({ pagina: 1, tamano: 100 });
    setLista(nueva);
    mostrar(nueva.casos);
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
  const esNuevo = (id: string) => {
    const llegada = llegadas.get(id);
    return llegada !== undefined && ahora - llegada < DURACION_NUEVO_MS;
  };
  const cargados = !lista ? "leyendo los casos"
    : lista.total > casos.length ? `últimos ${casos.length} de ${lista.total} casos`
    : `${casos.length} ${casos.length === 1 ? "caso cargado" : "casos cargados"}`;

  return (
    <div className="con-panel">
      <main className="pagina vivo" id="contenido" tabIndex={-1}>
        <header className="vivo__cabeza">
          <div>
            <h1>En vivo</h1>
            <p className="vivo__subtitulo">
              Laboratorio · {cargados} · se actualiza cada {intervaloS} segundos
              {modoDemo && " · llegadas simuladas con casos ficticios"}
            </p>
            {fallo && <p className="vivo__fallo" role="status">{fallo}</p>}
          </div>
          <div className="vivo__lado">
            <ul className="vivo__leyenda" aria-label="Leyenda">
              {ORDEN_PRIORIDAD.map((p) => (
                <li key={p}>
                  <span className={`punto punto--${CLASE_PRIORIDAD[p]}`} aria-hidden="true" />
                  {p === "Información insuficiente" ? "Insuficiente" : p}
                </li>
              ))}
              <li className="vivo__tamano">Tamaño = número de casos</li>
            </ul>
            {!panelFijo && (
              <button type="button" className="boton boton--secundario" aria-haspopup="dialog"
                      onClick={() => setPanel(true)}>
                Últimos casos
              </button>
            )}
          </div>
        </header>

        <section className="vivo__mapa" aria-label="Equipos">
          <Mapa equipos={equiposDe(casos)} externas={externasDe(casos, detalles)}
                importancias={importanciasDe(casos, detalles)} />
        </section>

        <Flujo lista={lista} casos={casos} />
      </main>
      <PanelLateral abierto={!panelFijo && panel} titulo="Hace un momento" alCerrar={() => setPanel(false)}>
        <PanelEnVivo lista={lista} detalles={detalles} ahora={ahora} esNuevo={esNuevo} />
      </PanelLateral>
    </div>
  );
}

function Flujo({ lista, casos }: { lista: ListaCasos | null; casos: readonly ResumenCaso[] }) {
  const cifra = (n: number) => (lista ? n : "—");
  const de = (p: string | null) => casos.filter((c) => c.prioridad_sugerida === p).length;
  const decididos = casos.filter((c) => c.tiene_decision).length;
  const sinSugerencia = de(null);
  return (
    <div className="flujo__caja">
      <ol className="flujo" aria-label="De la alerta a la decisión">
        <li><strong>{cifra(casos.length)}</strong> <span>alertas investigadas</span></li>
        <li><strong>SARA investiga</strong> <span>5 diligencias por alerta</span></li>
        <li>
          <strong>{cifra(de("Alta"))} Alta · {cifra(de("Media"))} Media</strong>{" "}
          <span>
            {cifra(de("Baja"))} Baja · {cifra(de("Información insuficiente"))} insuficiente
            {sinSugerencia > 0 && ` · ${sinSugerencia} sin sugerencia`}
          </span>
        </li>
        <li><strong>Analista decide</strong> <span>{cifra(decididos)} con decisión</span></li>
        <li><strong>{cifra(casos.length - decididos)}</strong> <span>pendientes</span></li>
      </ol>
    </div>
  );
}
