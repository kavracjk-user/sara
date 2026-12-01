/**
 * MODO DEMOSTRACIÓN: adaptador falso con casos FICTICIOS. No son datos de Wazuh ni
 * resultados de la evaluación. IPs de documentación (RFC 5737), dominios .test,
 * agentes del laboratorio sintético. Se activa con VITE_MODO_DEMO=true.
 *
 * Para probar «Investigar alerta» en demo:
 *   DEMO-NUEVA-1, DEMO-NUEVA-2  -> crea un caso nuevo
 *   DEMO-LENTA                  -> 504 (tiempo agotado)
 *   el id de un caso existente  -> 409 (lleva al caso)
 *   cualquier otro id válido    -> 404 (la alerta no existe)
 */
import type { ClienteSara } from "../api/cliente";
import { PATRON_ID } from "../api/cliente";
import { ErrorApi, MENSAJES } from "../api/errores";
import type {
  ArchivoExportado, DecisionSalida, EstadoPaso, ExpedienteSalida, FilaExportacion, FiltrosCasos,
  FormatoExportacion, ListaCasos, PasoSalida, Prioridad, ResumenCaso, Salud, SolicitudDecision,
} from "../api/tipos";

export const ETIQUETA_DEMO = "DATOS FICTICIOS DE DEMOSTRACIÓN";

export const PROCEDIMIENTO_DEMO = "DEMO-FICTICIO";
const COLUMNAS = ["id", "numero_caso", "tipo_alerta", "procedimiento", "t0", "t1",
  "minutos_hasta_decision", "prioridad_sugerida", "decision", "prioridad_considerada",
  "completitud"] as const;

/**
 * Un solo formato para t0 y t1 en la exportación de demo, igual al de la API
 * (datetime.isoformat() en UTC): AAAA-MM-DDTHH:MM:SS.ffffff+00:00.
 */
export function fechaExportacion(iso: string | null): string | null {
  return iso === null ? null : new Date(iso).toISOString().replace("Z", "000+00:00");
}

const MOTIVO_INSUFICIENTE = "Resultado: información insuficiente (no equivale a riesgo bajo).";

interface Semilla {
  id: string;
  numero: number;
  t0: string;
  tipo: "autenticacion" | "cambio_archivos" | "actividad_red" | "actividad_web" | "desconocido";
  regla: string;
  descripcion: string;
  nivel: number | null;
  agenteId: string;
  agente: string;
  ip: string | null;
  prioridad: Prioridad;
  nivelAlerta: "Alto" | "Medio" | "Bajo" | null;
  importancia: "Alta" | "Media" | "Baja" | "No catalogado";
  motivos: string[];
  corroborada?: boolean;
  relacionadas?: number;
  estados: [EstadoPaso, EstadoPaso, EstadoPaso, EstadoPaso, EstadoPaso];
  errorP4?: string;
  decisiones?: Omit<DecisionSalida, "registrada_en">[];
  ausentes?: string[];
}

const SEMILLAS: Semilla[] = [
  {
    id: "demo-0001", numero: 1, t0: "2026-11-20T09:12:00+00:00", tipo: "autenticacion",
    regla: "5763", descripcion: "sshd: brute force trying to get access to the system.",
    nivel: 10, agenteId: "001", agente: "srv-web", ip: "203.0.113.10", prioridad: "Alta",
    nivelAlerta: "Medio", importancia: "Alta", corroborada: true, relacionadas: 3,
    motivos: ["Nivel de regla 10 => alerta de nivel Medio.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Media.",
      "3 alerta(s) relacionada(s) corroboran la actividad: sube de Media a Alta."],
    estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "con_resultado"],
  },
  {
    id: "demo-0002", numero: 2, t0: "2026-11-20T10:03:00+00:00", tipo: "autenticacion",
    regla: "40112", descripcion: "Multiple authentication failures followed by a success.",
    nivel: 12, agenteId: "002", agente: "srv-bd", ip: "198.51.100.21", prioridad: "Alta",
    nivelAlerta: "Alto", importancia: "Alta",
    motivos: ["Nivel de regla 12 => alerta de nivel Alto.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Alta."],
    estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "sin_resultado"],
    decisiones: [{ decision: "escalar", justificacion: "Acceso correcto tras fallos repetidos (dato ficticio).",
      prioridad_considerada: "Alta", analista: "analista-demo" }],
  },
  {
    id: "demo-0003", numero: 3, t0: "2026-11-20T11:40:00+00:00", tipo: "cambio_archivos",
    regla: "550", descripcion: "Integrity checksum changed.", nivel: 7, agenteId: "002",
    agente: "srv-bd", ip: null, prioridad: "Media", nivelAlerta: "Medio", importancia: "Alta",
    motivos: ["Nivel de regla 7 => alerta de nivel Medio.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Media."],
    estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "sin_resultado"],
  },
  {
    id: "demo-0004", numero: 4, t0: "2026-11-21T08:15:00+00:00", tipo: "autenticacion",
    regla: "5760", descripcion: "sshd: authentication failed.", nivel: 5, agenteId: "004",
    agente: "pc-lab-01", ip: "10.10.0.21", prioridad: "Baja", nivelAlerta: "Bajo",
    importancia: "Baja",
    motivos: ["Nivel de regla 5 => alerta de nivel Bajo.", "Importancia del activo: Baja.",
      "Matriz de prioridad: Baja."],
    estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "sin_resultado"],
    decisiones: [{ decision: "descartar", justificacion: "Fallo aislado de un usuario de prueba (dato ficticio).",
      prioridad_considerada: "Baja", analista: "analista-demo" }],
  },
  {
    id: "demo-0005", numero: 5, t0: "2026-11-21T09:30:00+00:00", tipo: "actividad_red",
    regla: "86601", descripcion: "Suricata: Alert - conexión de prueba (ficticia).", nivel: 3,
    agenteId: "099", agente: "pc-nuevo", ip: "10.10.0.99", prioridad: "Información insuficiente",
    nivelAlerta: "Bajo", importancia: "No catalogado",
    motivos: ["Nivel de regla 3 => alerta de nivel Bajo.",
      "El activo no figura en el catálogo local.", MOTIVO_INSUFICIENTE],
    estados: ["con_resultado", "con_resultado", "con_resultado", "sin_resultado", "con_resultado"],
    relacionadas: 1,
  },
  {
    id: "demo-0006", numero: 6, t0: "2026-11-22T14:05:00+00:00", tipo: "actividad_red",
    regla: "4151", descripcion: "Multiple Firewall drop events from same source.", nivel: 10,
    agenteId: "002", agente: "srv-bd", ip: "10.10.0.41", prioridad: "Media", nivelAlerta: "Medio",
    importancia: "Alta",
    motivos: ["Nivel de regla 10 => alerta de nivel Medio.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Media.",
      "Atención: hubo pasos fallidos (P4_alertas_relacionadas); la ausencia de contexto no implica riesgo bajo."],
    estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "fallido"],
    errorP4: "ConnectionError: sin conexión con el índice (simulado)",
    decisiones: [{ decision: "solicitar_mas_informacion",
      justificacion: "Falta el contexto de alertas relacionadas (dato ficticio).",
      prioridad_considerada: "Media", analista: "analista-demo" }],
  },
  {
    id: "demo-0007", numero: 7, t0: "2026-11-23T07:50:00+00:00", tipo: "cambio_archivos",
    regla: "553", descripcion: "File deleted.", nivel: 7, agenteId: "003", agente: "pc-analista",
    ip: null, prioridad: "Media", nivelAlerta: "Medio", importancia: "Media",
    motivos: ["Nivel de regla 7 => alerta de nivel Medio.", "Importancia del activo: Media.",
      "Matriz de prioridad: Media.",
      "Atención: hubo pasos fallidos (P2_validacion); la ausencia de contexto no implica riesgo bajo."],
    ausentes: ["archivo_hash"],
    // Sin hash: falla la validación y el paso de indicadores queda «no aplicable».
    estados: ["con_resultado", "con_resultado", "no_aplicable", "con_resultado", "sin_resultado"],
  },
  {
    id: "demo-0008", numero: 8, t0: "2026-11-24T16:20:00+00:00", tipo: "desconocido",
    regla: "99999", descripcion: "Regla no catalogada (ficticia).", nivel: 4, agenteId: "003",
    agente: "pc-analista", ip: null, prioridad: "Información insuficiente", nivelAlerta: null,
    importancia: "Media",
    motivos: ["La regla 99999 no está catalogada: no se pudo determinar el tipo de alerta.",
      MOTIVO_INSUFICIENTE],
    estados: ["con_resultado", "con_resultado", "no_aplicable", "con_resultado", "sin_resultado"],
  },
];

/**
 * Modo «En vivo» en la demo: casos que «van llegando» para ensayar sin Docker. Son
 * ficticios y lo dicen en la descripción. El primero llega a los 6 s y luego uno cada
 * 9 s, hasta agotar la lista.
 */
export const PRIMERA_LLEGADA_MS = 6000;
export const ENTRE_LLEGADAS_MS = 9000;
export const MARCA_SIMULADA = "(llegada simulada, ficticia)";

const llegada = (s: Omit<Semilla, "id" | "numero" | "t0" | "estados">): Omit<Semilla, "id" | "numero" | "t0"> => ({
  ...s,
  descripcion: `${s.descripcion} ${MARCA_SIMULADA}`,
  estados: ["con_resultado", "con_resultado", "con_resultado", "con_resultado", "sin_resultado"],
});

export const LLEGADAS_SIMULADAS = [
  llegada({ tipo: "autenticacion", regla: "5760", descripcion: "sshd: authentication failed.",
    nivel: 5, agenteId: "004", agente: "pc-lab-01", ip: "192.0.2.101", prioridad: "Baja",
    nivelAlerta: "Bajo", importancia: "Baja",
    motivos: ["Nivel de regla 5 => alerta de nivel Bajo.", "Importancia del activo: Baja.",
      "Matriz de prioridad: Baja."] }),
  llegada({ tipo: "cambio_archivos", regla: "550", descripcion: "Integrity checksum changed.",
    nivel: 7, agenteId: "003", agente: "pc-analista", ip: null, prioridad: "Media",
    nivelAlerta: "Medio", importancia: "Media",
    motivos: ["Nivel de regla 7 => alerta de nivel Medio.", "Importancia del activo: Media.",
      "Matriz de prioridad: Media."] }),
  llegada({ tipo: "actividad_red", regla: "86601", descripcion: "Suricata: Alert - conexión de prueba.",
    nivel: 3, agenteId: "099", agente: "pc-nuevo", ip: "192.0.2.103",
    prioridad: "Información insuficiente", nivelAlerta: "Bajo", importancia: "No catalogado",
    motivos: ["Nivel de regla 3 => alerta de nivel Bajo.",
      "El activo no figura en el catálogo local.", MOTIVO_INSUFICIENTE] }),
  llegada({ tipo: "autenticacion", regla: "40112",
    descripcion: "Multiple authentication failures followed by a success.", nivel: 12,
    agenteId: "002", agente: "srv-bd", ip: "10.10.0.14", prioridad: "Alta", nivelAlerta: "Alto",
    importancia: "Alta",
    motivos: ["Nivel de regla 12 => alerta de nivel Alto.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Alta."] }),
  llegada({ tipo: "actividad_web", regla: "100101",
    descripcion: "Multiple web server requests from same source ip (possible HTTP flood).",
    nivel: 10, agenteId: "001", agente: "srv-web", ip: "10.10.0.13", prioridad: "Media",
    nivelAlerta: "Medio", importancia: "Alta",
    motivos: ["Nivel de regla 10 => alerta de nivel Medio.", "Importancia del activo: Alta.",
      "Matriz de prioridad: Media."] }),
];

const PASOS = ["P1_lectura_alerta", "P2_normalizacion", "P3_indicadores", "P4_catalogo_activos",
  "P4_alertas_relacionadas"] as const;

function mas(iso: string, segundos: number): string {
  return new Date(new Date(iso).getTime() + segundos * 1000).toISOString();
}

/** Horas que pone SARA, escritas como las escribe la API (isoformat en UTC). */
const horaApi = (iso: string) => fechaExportacion(iso) as string;

function minutos(t0: string, t1: string | null): number | null {
  return t1 === null ? null : (Date.parse(t1) - Date.parse(t0)) / 60_000;
}

function expediente(s: Semilla): ExpedienteSalida {
  const lectura = horaApi(mas(s.t0, 1));
  const pasos: PasoSalida[] = PASOS.map((paso, i) => ({
    paso,
    estado: s.estados[i] as EstadoPaso,
    inicio: horaApi(mas(s.t0, i)),
    fin: horaApi(mas(s.t0, i + 1)),
    reintentos: s.estados[i] === "fallido" ? 2 : 0,
    fuente: paso.startsWith("P1") || paso === "P4_alertas_relacionadas" ? "wazuh_indexer"
      : paso === "P4_catalogo_activos" ? "catalogo_local" : null,
    procedencia: paso.startsWith("P1") ? "consulta de solo lectura" : null,
    error: s.estados[i] === "fallido" ? (s.errorP4 ?? "error simulado") : null,
  }));
  if (s.ausentes?.length) {
    pasos.splice(2, 0, {
      paso: "P2_validacion", estado: "fallido", inicio: horaApi(mas(s.t0, 2)),
      fin: horaApi(mas(s.t0, 2)),
      reintentos: 0, fuente: "wazuh_indexer", procedencia: null,
      error: "Campos obligatorios ausentes: " + s.ausentes.join(", "),
    });
  }
  const dato = (nombre: string, valor: string | number | null, origen: string) => ({
    dato: nombre, valor: valor ?? "dato no disponible", procedencia: valor ? origen : null,
    obtenida_en: lectura,
  });
  const usuario = s.tipo === "autenticacion" ? "operador" : null;
  const ruta = s.tipo === "cambio_archivos" ? "/etc/demo.conf" : null;
  const evento = s.tipo === "cambio_archivos" ? "modified" : null;
  const registro = s.tipo === "autenticacion"
    ? `demo sshd: Failed password for operador from ${s.ip} (registro ficticio)`
    : s.tipo === "cambio_archivos" ? "File '/etc/demo.conf' modified (registro ficticio)" : null;
  const decisiones: DecisionSalida[] = (s.decisiones ?? []).map((d, i) => ({
    ...d, registrada_en: horaApi(mas(s.t0, 600 + i * 60)),
  }));
  const relacionadas = Array.from({ length: s.relacionadas ?? 0 }, (_, i) => ({
    id: `${s.id}-rel-${i + 1}`, regla_id: s.regla, regla_descripcion: s.descripcion,
    regla_nivel: s.nivel, marca_tiempo: mas(s.t0, -300 + i * 30), agente_nombre: s.agente,
  }));
  const t0 = horaApi(s.t0);
  const t1 = decisiones[0]?.registrada_en ?? null;
  return {
    id: s.id,
    numero_caso: `C-${String(s.numero).padStart(4, "0")}`,
    t0,
    t1,
    minutos_hasta_decision: minutos(t0, t1),
    alerta: {
      tipo_alerta: s.tipo, marca_tiempo: mas(s.t0, -5), regla_id: s.regla,
      regla_nivel: s.nivel, regla_descripcion: s.descripcion, agente_id: s.agenteId,
      agente_nombre: s.agente, ip_origen: s.ip, ip_destino: null,
      usuario, dominio: null, archivo_ruta: ruta, archivo_hash: null, evento,
      campos_ausentes: s.ausentes ?? [],
    },
    evidencia: [
      dato("id_wazuh", `demo.${s.numero}`, "id"),
      dato("marca_tiempo", mas(s.t0, -5), "@timestamp"),
      dato("regla_id", s.regla, "rule.id"),
      dato("regla_nivel", s.nivel, "rule.level"),
      dato("regla_descripcion", s.descripcion, "rule.description"),
      dato("agente_id", s.agenteId, "agent.id"),
      dato("agente_nombre", s.agente, "agent.name"),
      ...(s.tipo === "cambio_archivos"
        ? [dato("archivo_ruta", ruta, "syscheck.path"), dato("evento", evento, "syscheck.event"),
          dato("archivo_hash", null, "syscheck.sha256_after")]
        : [dato("ip_origen", s.ip, "data.srcip")]),
      ...(s.tipo === "autenticacion" ? [dato("usuario", usuario, "data.dstuser")] : []),
      dato("full_log", registro, "full_log"),
    ],
    indicadores: s.ip ? [{ tipo: "ip", valor: s.ip, origen_campo: "ip_origen" }] : [],
    pasos,
    alertas_relacionadas: relacionadas,
    total_relacionadas: relacionadas.length,
    prioridad: { nivel: s.prioridad, motivos: s.motivos, nivel_alerta: s.nivelAlerta,
      importancia: s.importancia, corroborada: Boolean(s.corroborada) },
    decisiones,
  };
}

function resumen(e: ExpedienteSalida): ResumenCaso {
  const ultima = e.decisiones[e.decisiones.length - 1];
  return {
    id: e.id, numero_caso: e.numero_caso, tipo_alerta: e.alerta.tipo_alerta,
    regla_id: e.alerta.regla_id, regla_nivel: e.alerta.regla_nivel, agente_id: e.alerta.agente_id,
    agente_nombre: e.alerta.agente_nombre, prioridad_sugerida: e.prioridad?.nivel ?? null,
    tiene_decision: e.decisiones.length > 0, decision: ultima?.decision ?? null, t0: e.t0, t1: e.t1,
  };
}

export class ClienteDemo implements ClienteSara {
  private casos: ExpedienteSalida[] = SEMILLAS.map(expediente);
  private siguiente = SEMILLAS.length + 1;
  private readonly espera: (ms: number) => Promise<void>;

  private llegadas = 0;
  private proximaLlegada: number | null = null;

  /** Vuelve al estado inicial: decisiones y casos creados durante la demostración. */
  restablecer(): void {
    this.casos = SEMILLAS.map(expediente);
    this.siguiente = SEMILLAS.length + 1;
    this.llegadas = 0;
    this.proximaLlegada = null;
  }

  /** Lo llama cada consulta del modo «En vivo»: añade un caso ficticio cuando toca. */
  simularLlegada(ahora: number = Date.now()): void {
    this.proximaLlegada ??= ahora + PRIMERA_LLEGADA_MS;
    const plantilla = LLEGADAS_SIMULADAS[this.llegadas];
    if (!plantilla || ahora < this.proximaLlegada) return;
    this.llegadas += 1;
    this.proximaLlegada = ahora + ENTRE_LLEGADAS_MS;
    this.casos.push(expediente({
      ...plantilla, id: `demo-vivo-${this.llegadas}`, numero: this.siguiente++,
      t0: new Date(ahora).toISOString(),
    }));
  }

  constructor(espera: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) {
    this.espera = espera;
  }

  async salud(): Promise<Salud> {
    return { estado: "ok", dependencias: { indexador: "disponible", base_de_datos: "disponible" } };
  }

  async listarCasos(f: FiltrosCasos = {}): Promise<ListaCasos> {
    const pagina = f.pagina ?? 1;
    const tamano = f.tamano ?? 20;
    const todos = [...this.casos]
      .sort((a, b) => b.t0.localeCompare(a.t0))
      .filter((e) => !f.prioridad || e.prioridad?.nivel === f.prioridad)
      .filter((e) => f.con_decision === undefined || (e.decisiones.length > 0) === f.con_decision);
    return { pagina, tamano, total: todos.length,
      casos: todos.slice((pagina - 1) * tamano, pagina * tamano).map(resumen) };
  }

  async obtenerCaso(id: string): Promise<ExpedienteSalida> {
    const e = this.casos.find((c) => c.id === id);
    if (!e) throw new ErrorApi("no_encontrado", "No existe un caso con ese id.", 404);
    return structuredClone(e);
  }

  async investigar(idAlerta: string): Promise<ExpedienteSalida> {
    if (!PATRON_ID.test(idAlerta)) {
      throw new ErrorApi("datos_invalidos", "El id de la alerta no tiene un formato válido.", 422);
    }
    if (this.casos.some((c) => c.id === idAlerta)) {
      throw new ErrorApi("caso_existente", "Ya existe un caso para esa alerta.", 409);
    }
    if (idAlerta === "DEMO-LENTA") {
      await this.espera(300);
      throw new ErrorApi("tiempo_agotado", MENSAJES.tiempo_agotado, 504);
    }
    if (idAlerta !== "DEMO-NUEVA-1" && idAlerta !== "DEMO-NUEVA-2") {
      throw new ErrorApi("no_encontrado", "La alerta no existe en el índice.", 404);
    }
    const base = SEMILLAS[2] as Semilla;
    const nuevo = expediente({ ...base, id: idAlerta, numero: this.siguiente++,
      t0: new Date().toISOString(), decisiones: [] });
    this.casos.push(nuevo);
    return structuredClone(nuevo);
  }

  async decidir(id: string, s: SolicitudDecision): Promise<ExpedienteSalida> {
    const e = this.casos.find((c) => c.id === id);
    if (!e) throw new ErrorApi("no_encontrado", "No existe un caso con ese id.", 404);
    if (!s.justificacion.trim()) {
      throw new ErrorApi("datos_invalidos", "La justificación es obligatoria.", 422);
    }
    const ultima = e.decisiones[e.decisiones.length - 1];
    if (ultima && ultima.decision === s.decision && ultima.justificacion === s.justificacion.trim()
        && ultima.prioridad_considerada === s.prioridad_considerada && ultima.analista === s.analista) {
      throw new ErrorApi("decision_repetida", "La decisión es idéntica a la última registrada.", 409);
    }
    const ahora = horaApi(new Date().toISOString());
    e.decisiones.push({ ...s, justificacion: s.justificacion.trim(), registrada_en: ahora });
    e.t1 ??= ahora;
    e.minutos_hasta_decision = minutos(e.t0, e.t1);
    return structuredClone(e);
  }

  /** Mismas columnas que GET /exportacion; «procedimiento» rotula cada fila como ficticia. */
  async exportar(formato: FormatoExportacion): Promise<ArchivoExportado> {
    const filas: FilaExportacion[] = [...this.casos]
      .sort((a, b) => a.t0.localeCompare(b.t0))
      .map((e) => {
        const primera = e.decisiones[0];
        return {
          id: e.id, numero_caso: e.numero_caso, tipo_alerta: e.alerta.tipo_alerta,
          procedimiento: PROCEDIMIENTO_DEMO,
          t0: e.t0, t1: e.t1,
          minutos_hasta_decision: minutos(e.t0, e.t1),
          prioridad_sugerida: e.prioridad?.nivel ?? null,
          decision: primera?.decision ?? null,
          prioridad_considerada: primera?.prioridad_considerada ?? null,
          completitud: e.alerta.campos_ausentes.length ? 85.7 : 100,
        };
      });
    const contenido = formato === "json"
      // Misma forma que la API: el rótulo ficticio va en «procedimiento» y en el nombre.
      ? JSON.stringify({ casos: filas })
      : [COLUMNAS.join(","), ...filas.map((f) => COLUMNAS.map((c) => f[c] ?? "").join(","))]
        .join("\n") + "\n";
    return {
      blob: new Blob([contenido], { type: formato === "json" ? "application/json" : "text/csv" }),
      nombre: `sara_DEMO-FICTICIO.${formato}`,
    };
  }
}
