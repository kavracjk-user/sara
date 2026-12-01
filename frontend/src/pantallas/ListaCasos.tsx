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
import { estadoDe, PASO_CATALOGO, textoValor } from "./expediente/modelo";
import { BarraEnVivo } from "./envivo/BarraEnVivo";
import { PanelActividad } from "./envivo/PanelActividad";
import { useListaEnVivo } from "./envivo/useListaEnVivo";
import { InvestigarAlerta } from "./InvestigarAlerta";
import { contar, ordenar, ORDENES, type Orden } from "./orden";
import "./lista.css";

const TAMANO = 100;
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
  const [motivos, setMotivos] = useState<Record<string, string>>({});
  const [intento, setIntento] = useState(0);

  const consulta = JSON.stringify({ pagina, prioridad, estado, intento });
  const carga = useMemo<Carga>(() => (
    respuesta?.consulta !== consulta ? { estado: "cargando" }
      : "lista" in respuesta ? { estado: "listo", lista: respuesta.lista }
      : { estado: "error", mensaje: respuesta.error }), [respuesta, consulta]);
  const pedidos = useRef(new Set<string>());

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

  // El listado no trae los motivos: para «Información insuficiente» se piden al expediente.
  useEffect(() => {
    if (carga.estado !== "listo") return;
    const faltan = carga.lista.casos.filter(
      (c) => c.prioridad_sugerida === "Información insuficiente" && !pedidos.current.has(c.id));
    for (const c of faltan) {
      pedidos.current.add(c.id);
      cliente.obtenerCaso(c.id)
        // Si el catálogo falló, la API igual dice «no figura»: se corrige la lectura.
        .then((e) => estadoDe(e.pasos, PASO_CATALOGO) === "fallido"
          ? "No se pudo consultar el catálogo de activos."
          : motivoInsuficiencia(e.prioridad?.motivos ?? []))
        .catch(() => null)
        .then((m) => setMotivos((prev) => ({ ...prev, [c.id]: m ?? "Motivo no disponible." })));
    }
  }, [carga, cliente]);

  const visibles = useMemo(() => {
    if (carga.estado !== "listo") return [];
    const texto = busqueda.trim().toLowerCase();
    return ordenar(carga.lista.casos, orden)
      .filter((c) => estado === "todos" || estado === "pendiente" || c.decision === estado)
      .filter((c) => !texto || [c.numero_caso, c.agente_nombre, c.agente_id]
        .some((v) => (v ?? "").toLowerCase().includes(texto)));
  }, [carga, estado, busqueda, orden]);

  const reintentar = useCallback(() => setIntento((i) => i + 1), []);
  const hayFiltros = prioridad !== null || estado !== "todos" || busqueda.trim() !== "";

  return (
    <main className="pagina" id="contenido" tabIndex={-1}>
      <div>
        <div className="etiqueta">Archivo de casos</div>
        <h1 className="lista__titulo">Casos investigados</h1>
        {carga.estado === "listo" && <Resumen lista={carga.lista} filtrado={hayFiltros} />}
        <p className="lista__nota">
          La prioridad es una sugerencia de SARA con sus motivos. La decisión es siempre del analista.
        </p>
      </div>

      {carga.estado === "listo" && <AvisoContrato faltan={revisarLista(carga.lista)} />}

      <ComoFunciona abiertaAlInicio={modoDemo} />

      <BarraEnVivo vivo={vivo} modoDemo={modoDemo} />

      {carga.estado === "listo" && (
        <Contadores lista={carga.lista} filtrado={hayFiltros} />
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
            <Tabla casos={visibles} motivos={motivos} esNuevo={vivo.esNuevo} />
          )}
        </section>
        {carga.estado === "listo" && carga.lista.total > TAMANO && (
          <Paginacion pagina={pagina} total={carga.lista.total} cambiar={setPagina} />
        )}
      </div>

      {carga.estado === "listo" && <PanelActividad casos={carga.lista.casos} />}
    </main>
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

/** Solo cuentan los casos cargados en esta página (hasta 100) con los filtros puestos. */
function Contadores({ lista, filtrado }: { lista: Lista; filtrado: boolean }) {
  const n = contar(lista.casos);
  const parcial = lista.total > lista.casos.length;
  return (
    <section className="contadores" aria-label="Contadores de casos" data-recorrido="contadores">
      <dl>
        <div><dt>Pendientes de decisión</dt><dd className="mono">{n.pendientes}</dd></div>
        <div><dt>Alta pendientes</dt><dd className="mono">{n.altaPendientes}</dd></div>
        <div><dt>Con decisión</dt><dd className="mono">{n.conDecision}</dd></div>
      </dl>
      <p>
        Calculados con {lista.casos.length} casos cargados
        {filtrado ? ", con los filtros puestos" : ""}
        {parcial ? ` (de ${lista.total}; faltan los de otras páginas)` : ""}.
      </p>
    </section>
  );
}

function Tabla({ casos, motivos, esNuevo }: {
  casos: ResumenCaso[];
  motivos: Record<string, string>;
  esNuevo: (id: string) => boolean;
}) {
  return (
    <table className="lista__tabla apilable">
      <thead>
        <tr>
          <th scope="col">Caso</th>
          <th scope="col">Investigada por SARA</th>
          <th scope="col">Agente / activo</th>
          <th scope="col">Regla</th>
          <th scope="col">Prioridad sugerida</th>
          <th scope="col">Estado de revisión</th>
        </tr>
      </thead>
      <tbody>
        {casos.map((c) => (
          <tr key={c.id} data-prioridad={c.prioridad_sugerida ?? ""}
              className={esNuevo(c.id) ? "lista__fila--nueva" : undefined}>
            <td data-etiqueta="Caso">
              <Link className="mono lista__numero" to={"/casos/" + encodeURIComponent(c.id)}>
                {numeroDeCaso(c) ?? "Sin número"}
              </Link>
              {esNuevo(c.id) && <span className="marca-nuevo">NUEVO</span>}
              {!numeroDeCaso(c) && (
                <span className="mono secundario lista__menor lista__id">alerta {c.id}</span>
              )}
            </td>
            <td data-etiqueta="Investigada por SARA" className="mono">{fechaUtc(c.t0)}</td>
            <td data-etiqueta="Agente / activo">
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
            <td data-etiqueta="Prioridad sugerida">
              <SelloPrioridad nivel={c.prioridad_sugerida} />
              {c.prioridad_sugerida === "Información insuficiente" && (
                <span className="lista__motivo">
                  {motivos[c.id] ?? "Consultando el motivo…"}
                </span>
              )}
            </td>
            <td data-etiqueta="Estado de revisión">
              {c.decision ? (
                <span className="lista__decidido">Decidido: {ETIQUETA_DECISION[c.decision] ?? c.decision}</span>
              ) : (
                <span className="no-disponible">Pendiente de decisión</span>
              )}
            </td>
          </tr>
        ))}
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
