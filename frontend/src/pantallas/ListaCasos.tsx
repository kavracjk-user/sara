import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { revisarLista } from "../api/contrato";
import { esErrorApi } from "../api/errores";
import { numeroDeCaso } from "../api/lectura";
import { PRIORIDADES, type ListaCasos as Lista, type Prioridad, type ResumenCaso } from "../api/tipos";
import { AvisoContrato } from "../componentes/AvisoContrato";
import { ComoFunciona } from "../componentes/ComoFunciona";
import { SelloPrioridad } from "../componentes/SelloPrioridad";
import { useSesionActiva } from "../sesion/sesion";
import { ETIQUETA_DECISION, ETIQUETA_TIPO, fechaUtc, motivoInsuficiencia } from "./formato";
import { PanelLateral } from "../componentes/shell/PanelLateral";
import { usePanelFijo } from "../componentes/shell/useAnchura";
import { useVistas } from "../datos/vistas";
import { leido, useAlmacenDetalles, useDetalles, type Detalle } from "../datos/detalles";
import { enPeriodo, hace, PERIODOS, porEquipo, type Periodo } from "./casos/metricas";
import { PanelCaso } from "./casos/PanelCaso";
import { Graficos, Kpis } from "./casos/Resumenes";
import { estadoDe, PASO_CATALOGO, textoValor } from "./expediente/modelo";
import { BarraEnVivo } from "./envivo/BarraEnVivo";
import { PanelActividad } from "./envivo/PanelActividad";
import { useListaEnVivo } from "./envivo/useListaEnVivo";
import { InvestigarAlerta } from "./InvestigarAlerta";
import { ordenar, ORDENES, type Orden } from "./orden";
import "./lista.css";
import "./casos/casos.css";

const TAMANO = 100;
const SIN_CASOS: ResumenCaso[] = [];
type FiltroEstado = "todos" | "pendiente" | "escalar" | "descartar" | "solicitar_mas_informacion";
const ESTADOS: { valor: FiltroEstado; texto: string }[] = [
  { valor: "todos", texto: "Todos" },
  { valor: "pendiente", texto: "Pendiente de decisión" },
  { valor: "escalar", texto: "Escalar" },
  { valor: "descartar", texto: "Descartar" },
  { valor: "solicitar_mas_informacion", texto: "Solicitar más información" },
];

type Carga =
  | { estado: "cargando" }
  | { estado: "error"; mensaje: string }
  | { estado: "listo"; lista: Lista };

/** Respuesta de una consulta concreta; si la consulta cambió, se está cargando otra. */
type Respuesta = { consulta: string } & ({ lista: Lista } | { error: string });

export function ListaCasos() {
  const { cliente, modoDemo } = useSesionActiva();
  const [prioridad, setPrioridad] = useState<Prioridad | null>(null);
  const [estado, setEstado] = useState<FiltroEstado>("todos");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("revision");
  const [pagina, setPagina] = useState(1);
  const [respuesta, setRespuesta] = useState<Respuesta | null>(null);
  const [investigando, setInvestigando] = useState(false);
  const [equipo, setEquipo] = useState("");
  const [periodo, setPeriodo] = useState<Periodo>("todo");
  const [elegido, setElegido] = useState<string | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());
  const panelFijo = usePanelFijo();
  const { marcarLectura, recordarCaso } = useVistas();
  const { detalles: almacen } = useAlmacenDetalles();
  const [intento, setIntento] = useState(0);

  const consulta = JSON.stringify({ pagina, prioridad, estado, intento });
  const carga = useMemo<Carga>(() => (
    respuesta?.consulta !== consulta ? { estado: "cargando" }
      : "lista" in respuesta ? { estado: "listo", lista: respuesta.lista }
      : { estado: "error", mensaje: respuesta.error }), [respuesta, consulta]);
  // La misma consulta de siempre; la usan la carga normal y el modo «En vivo».
  const pedir = useCallback(() => cliente.listarCasos({
    pagina, tamano: TAMANO,
    ...(prioridad ? { prioridad } : {}),
    ...(estado === "todos" ? {} : { con_decision: estado !== "pendiente" }),
  }), [cliente, pagina, prioridad, estado]);

  useEffect(() => {
    let vigente = true;
    const actual = JSON.stringify({ pagina, prioridad, estado, intento });
    pedir()
      .then((lista) => vigente && setRespuesta({ consulta: actual, lista }))
      .catch((err: unknown) => vigente && setRespuesta({ consulta: actual, error: mensajeError(err) }));
    return () => {
      vigente = false;
    };
  }, [pedir, pagina, prioridad, estado, intento]);

  // Una respuesta del sondeo pedida con otros filtros no debe pisar los actuales.
  const consultaActual = useRef(consulta);
  useEffect(() => {
    consultaActual.current = consulta;
  }, [consulta]);
  const vivo = useListaEnVivo({
    listaVisible: carga.estado === "listo" ? carga.lista : null,
    listo: respuesta?.consulta === consulta,
    pedir: async () => {
      // En la demo ficticia no hay ingesta: las llegadas se simulan en memoria.
      if (modoDemo) (cliente as { simularLlegada?: () => void }).simularLlegada?.();
      return pedir();
    },
    aplicar: useCallback((lista: Lista) => {
      setRespuesta({ consulta: consultaActual.current, lista });
    }, []),
  });
  const { descartarRetenida } = vivo;
  useEffect(() => {
    descartarRetenida();
  }, [consulta, descartarRetenida]);

  useDetalles(carga.estado === "listo" ? carga.lista.casos : SIN_CASOS);
  useEffect(() => {
    if (respuesta && "lista" in respuesta) marcarLectura();
  }, [respuesta, marcarLectura]);
  useEffect(() => {
    if (elegido) recordarCaso(elegido);
  }, [elegido, recordarCaso]);
  useEffect(() => {
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    return () => clearInterval(reloj);
  }, []);

  const visibles = useMemo(() => {
    if (carga.estado !== "listo") return [];
    const texto = busqueda.trim().toLowerCase();
    return ordenar(carga.lista.casos, orden)
      .filter((c) => estado === "todos" || estado === "pendiente" || c.decision === estado)
      .filter((c) => !equipo || (c.agente_nombre ?? "Sin nombre") === equipo)
      .filter((c) => enPeriodo(c, periodo, ahora))
      .filter((c) => !texto || [c.numero_caso, c.agente_nombre, c.agente_id]
        .some((v) => (v ?? "").toLowerCase().includes(texto)));
  }, [carga, estado, busqueda, orden, equipo, periodo, ahora]);

  // Atajos J / K: siguiente y anterior caso. No actúan mientras se escribe.
  const abrirPanel = panelFijo;
  useEffect(() => {
    function tecla(e: KeyboardEvent) {
      const en = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey
          || (en instanceof Element && en.closest("input, textarea, select, [role=dialog]"))) return;
      const paso = e.key === "j" ? 1 : e.key === "k" ? -1 : 0;
      if (!paso || !abrirPanel || visibles.length === 0) return;
      const i = visibles.findIndex((c) => c.id === elegido);
      const siguiente = visibles[Math.min(visibles.length - 1, Math.max(0, i + paso))];
      if (siguiente) setElegido(siguiente.id);
    }
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [visibles, elegido, abrirPanel]);

  const actualizarLista = () => {
    const actual = consultaActual.current;
    pedir().then((lista) => setRespuesta({ consulta: actual, lista })).catch(() => undefined);
  };

  const reintentar = useCallback(() => setIntento((i) => i + 1), []);
  const hayFiltros = prioridad !== null || estado !== "todos" || busqueda.trim() !== "";

  return (
    <div className="con-panel">
    <main className="pagina" id="contenido" tabIndex={-1}>
      <div>
        <div className="lista__encabezado">
          <h1 className="lista__titulo">Casos investigados</h1>
          <Link className="boton boton--secundario lista__exportar" to="/exportacion">Exportar</Link>
        </div>
        {carga.estado === "listo" && <Resumen lista={carga.lista} filtrado={hayFiltros} />}
        <p className="lista__nota">
          La prioridad es una sugerencia de SARA con sus motivos. La decisión es siempre del analista.
        </p>
      </div>

      {carga.estado === "listo" && <AvisoContrato faltan={revisarLista(carga.lista)} />}

      <ComoFunciona abiertaAlInicio={modoDemo} />

      <BarraEnVivo vivo={vivo} modoDemo={modoDemo} />

      {carga.estado === "listo" && (
        <>
          <Kpis lista={carga.lista} filtrado={hayFiltros} detalles={almacen} />
          <Graficos lista={carga.lista} />
        </>
      )}

      <div className="lista__herramientas">
        <div className="campo lista__busqueda">
          <label htmlFor="busqueda">Buscar por número de caso o agente</label>
          <input id="busqueda" type="search" value={busqueda} placeholder="C-0007 o srv-web"
                 onChange={(e) => setBusqueda(e.target.value)} />
        </div>
        <div className="campo">
          <label htmlFor="estado">Estado de revisión</label>
          <select id="estado" value={estado} onChange={(e) => {
            setEstado(e.target.value as FiltroEstado);
            setPagina(1);
          }}>
            {ESTADOS.map((s) => <option key={s.valor} value={s.valor}>{s.texto}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="equipo">Equipo</label>
          <select id="equipo" value={equipo} onChange={(e) => setEquipo(e.target.value)}>
            <option value="">Todos</option>
            {(carga.estado === "listo" ? porEquipo(carga.lista.casos) : []).map((x) => (
              <option key={x.equipo} value={x.equipo}>{x.equipo}</option>
            ))}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="periodo">Periodo</label>
          <select id="periodo" value={periodo} onChange={(e) => setPeriodo(e.target.value as Periodo)}>
            {PERIODOS.map((x) => <option key={x.valor} value={x.valor}>{x.texto}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="orden">Ordenar por</label>
          <select id="orden" value={orden} onChange={(e) => setOrden(e.target.value as Orden)}>
            {ORDENES.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        </div>
        <button className="boton" type="button" onClick={() => setInvestigando(true)}
                aria-expanded={investigando}>
          Investigar alerta
        </button>
      </div>

      {investigando && <InvestigarAlerta alCerrar={() => setInvestigando(false)} />}

      <div>
        <div className="lista__pestanas" role="group" aria-label="Filtrar por prioridad sugerida">
          {[null, ...PRIORIDADES].map((p) => (
            <button key={p ?? "todas"} type="button" aria-pressed={prioridad === p}
                    className={"lista__pestana" + (prioridad === p ? " lista__pestana--activa" : "")}
                    onClick={() => {
                      setPrioridad(p);
                      setPagina(1);
                    }}>
              {p ?? "Todas"}
            </button>
          ))}
        </div>
        <section className="lista__hoja" aria-label="Registro de casos" aria-busy={carga.estado === "cargando"}
                 onPointerMove={vivo.tocar} onPointerDown={vivo.tocar} onPointerLeave={vivo.soltar}
                 onKeyDown={vivo.tocar} onFocus={vivo.tocar} onWheel={vivo.tocar}>
          {carga.estado === "cargando" && (
            <div className="aviso lista__aviso" role="status">
              Abriendo el archivo de casos…
              <p>Consultando la API de SARA.</p>
            </div>
          )}
          {carga.estado === "error" && (
            <div className="aviso aviso--error lista__aviso" role="alert">
              No se pudo abrir el archivo de casos.
              <p>{carga.mensaje}</p>
              <button className="boton boton--secundario" type="button" onClick={reintentar}>
                Reintentar
              </button>
            </div>
          )}
          {carga.estado === "listo" && carga.lista.total === 0 && !hayFiltros && (
            <div className="aviso lista__aviso">
              El archivo no tiene casos todavía.
              <p>Usa «Investigar alerta» con el id de una alerta de Wazuh para abrir el primero.</p>
            </div>
          )}
          {carga.estado === "listo" && visibles.length === 0 && (carga.lista.total > 0 || hayFiltros) && (
            <div className="aviso lista__aviso">
              Ningún caso coincide con los filtros.
              <p>Cambia la prioridad, el estado o la búsqueda.</p>
            </div>
          )}
          {carga.estado === "listo" && visibles.length > 0 && (
            <Tabla casos={visibles} detalles={almacen} esNuevo={vivo.esNuevo} ahora={ahora}
                   elegido={elegido} elegir={setElegido} />
          )}
        </section>
        {carga.estado === "listo" && carga.lista.total > TAMANO && (
          <Paginacion pagina={pagina} total={carga.lista.total} cambiar={setPagina} />
        )}
      </div>

      {carga.estado === "listo" && <PanelActividad casos={carga.lista.casos} />}
      {panelFijo && (
        <p className="lista__atajos"><kbd>J</kbd> / <kbd>K</kbd> caso siguiente / anterior.</p>
      )}
    </main>
    <PanelLateral abierto={elegido !== null} titulo="Caso seleccionado"
                  alCerrar={() => setElegido(null)}>
      {elegido
        ? <PanelCaso key={elegido} id={elegido} alDecidir={actualizarLista} />
        : <p className="panel__vacio">Elige un caso de la lista (su resumen) para verlo aquí y registrar tu decisión.</p>}
    </PanelLateral>
    </div>
  );
}

function Resumen({ lista, filtrado }: { lista: Lista; filtrado: boolean }) {
  return (
    <p className="lista__resumen">
      <strong>{lista.total} {lista.total === 1 ? "caso" : "casos"}</strong>
      {filtrado ? " con estos filtros." : " en el archivo."}
    </p>
  );
}

function motivoDe(d: Detalle | undefined): string {
  if (d === undefined) return "Consultando el motivo…";
  const e = leido(d);
  if (!e) return "Motivo no disponible.";
  // Si el catálogo falló, la API igual dice «no figura»: se corrige la lectura.
  return estadoDe(e.pasos, PASO_CATALOGO) === "fallido"
    ? "No se pudo consultar el catálogo de activos."
    : motivoInsuficiencia(e.prioridad?.motivos ?? []) ?? "Motivo no disponible.";
}

function Tabla({ casos, detalles, esNuevo, ahora, elegido, elegir }: {
  casos: ResumenCaso[];
  detalles: ReadonlyMap<string, Detalle>;
  esNuevo: (id: string) => boolean;
  ahora: number;
  elegido: string | null;
  elegir: (id: string) => void;
}) {
  return (
    <table className="lista__tabla apilable">
      <thead>
        <tr>
          <th scope="col">Prioridad</th>
          <th scope="col">Caso</th>
          <th scope="col">Resumen</th>
          <th scope="col">Activo</th>
          <th scope="col">Regla</th>
          <th scope="col">IP origen</th>
          <th scope="col">Investigada</th>
          <th scope="col">Decisión</th>
        </tr>
      </thead>
      <tbody>
        {casos.map((c) => {
          const e = leido(detalles.get(c.id));
          return (
            <tr key={c.id} data-prioridad={c.prioridad_sugerida ?? ""}
                aria-selected={elegido === c.id}
                className={esNuevo(c.id) ? "lista__fila--nueva" : undefined}
                onClick={(ev) => {
                  if (!(ev.target as HTMLElement).closest("a, button")) elegir(c.id);
                }}>
              <td data-etiqueta="Prioridad">
                <SelloPrioridad nivel={c.prioridad_sugerida} />
                {c.prioridad_sugerida === "Información insuficiente" && (
                  <span className="lista__motivo">{motivoDe(detalles.get(c.id))}</span>
                )}
              </td>
              <td data-etiqueta="Caso">
                <Link className="mono lista__numero" to={"/casos/" + encodeURIComponent(c.id)}>
                  {numeroDeCaso(c) ?? "Sin número"}
                </Link>
                {esNuevo(c.id) && <span className="marca-nuevo">NUEVO</span>}
                {!numeroDeCaso(c) && (
                  <span className="mono secundario lista__menor lista__id">alerta {c.id}</span>
                )}
              </td>
              <td data-etiqueta="Resumen">
                <button type="button" className="lista__ver" onClick={() => elegir(c.id)}
                        aria-label={`Ver en el panel el caso ${numeroDeCaso(c) ?? c.id}`}>
                  <span className="lista__resumen-texto">
                    {e?.alerta.regla_descripcion ?? ETIQUETA_TIPO[c.tipo_alerta] ?? c.tipo_alerta}
                  </span>
                </button>
                {/* Solo en columnas estrechas, donde se ocultan «Regla» e «IP origen». */}
                <span className="lista__compacto mono secundario">
                  regla {c.regla_id ?? "—"}{e?.alerta.ip_origen ? ` · ${e.alerta.ip_origen}` : ""}
                </span>
              </td>
              <td data-etiqueta="Activo">
                {c.agente_nombre ?? <span className="no-disponible">{textoValor(c.agente_nombre)}</span>}
                <br /><span className="mono secundario lista__menor">agente {c.agente_id ?? "—"}</span>
              </td>
              <td data-etiqueta="Regla">
                <span className="mono">{c.regla_id ?? "—"}</span>
                <br /><span className="secundario lista__menor">
                  {ETIQUETA_TIPO[c.tipo_alerta] ?? c.tipo_alerta} · nivel{" "}
                  <span className="mono">{c.regla_nivel ?? "—"}</span>
                </span>
              </td>
              <td data-etiqueta="IP origen" className="mono">{e?.alerta.ip_origen ?? "—"}</td>
              <td data-etiqueta="Investigada">
                {hace(c.t0, ahora)}
                <br /><span className="mono secundario lista__menor">{fechaUtc(c.t0)}</span>
              </td>
              <td data-etiqueta="Decisión">
                {c.decision ? (
                  <span className="lista__decidido">Decidido: {ETIQUETA_DECISION[c.decision] ?? c.decision}</span>
                ) : (
                  <span className="no-disponible">Pendiente de decisión</span>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Paginacion({ pagina, total, cambiar }: { pagina: number; total: number; cambiar: (p: number) => void }) {
  const paginas = Math.ceil(total / TAMANO);
  return (
    <nav className="lista__paginacion" aria-label="Páginas">
      <button className="boton boton--secundario" type="button" disabled={pagina <= 1}
              onClick={() => cambiar(pagina - 1)}>Anterior</button>
      <span className="mono">Página {pagina} de {paginas}</span>
      <button className="boton boton--secundario" type="button" disabled={pagina >= paginas}
              onClick={() => cambiar(pagina + 1)}>Siguiente</button>
    </nav>
  );
}

function mensajeError(err: unknown): string {
  if (esErrorApi(err)) {
    if (err.tipo === "no_autorizado") return "Tu clave dejó de ser válida. Sal y vuelve a entrar.";
    return err.message;
  }
  return "Error inesperado al leer los casos.";
}
