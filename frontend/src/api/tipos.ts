/**
 * Tipos de la API de SARA, derivados de docs/api/openapi.json (fases 4 y 4b).
 * Cada tipo tiene su lista de campos (CAMPOS) comprobada por TypeScript con `satisfies`
 * y por una prueba contra el openapi.json: si el contrato cambia, algo falla.
 */
export type Prioridad = "Alta" | "Media" | "Baja" | "Información insuficiente";
export const PRIORIDADES: readonly Prioridad[] = ["Alta", "Media", "Baja", "Información insuficiente"];

export type Decision = "escalar" | "descartar" | "solicitar_mas_informacion";
export const DECISIONES: readonly Decision[] = ["escalar", "descartar", "solicitar_mas_informacion"];

export type EstadoPaso = "con_resultado" | "sin_resultado" | "fallido" | "no_aplicable";

export interface Salud {
  estado: "ok" | "degradado";
  dependencias: Record<string, "disponible" | "no disponible">;
}

export interface ResumenCaso {
  id: string;
  numero_caso: string | null;
  tipo_alerta: string;
  regla_id: string | null;
  regla_nivel: number | null;
  agente_id: string | null;
  agente_nombre: string | null;
  prioridad_sugerida: string | null;
  tiene_decision: boolean;
  decision: string | null;
  t0: string;
  t1: string | null;
}

export interface ListaCasos {
  pagina: number;
  tamano: number;
  total: number;
  casos: ResumenCaso[];
}

export interface Alerta {
  tipo_alerta: string;
  marca_tiempo: string | null;
  regla_id: string | null;
  regla_nivel: number | null;
  regla_descripcion: string | null;
  agente_id: string | null;
  agente_nombre: string | null;
  ip_origen: string | null;
  ip_destino: string | null;
  usuario: string | null;
  dominio: string | null;
  archivo_ruta: string | null;
  archivo_hash: string | null;
  evento: string | null;
  campos_ausentes: string[];
}

export interface DatoEvidencia {
  dato: string;
  valor: unknown;
  procedencia: string | null;
  obtenida_en: string | null;
}

export interface IndicadorSalida {
  tipo: string;
  valor: string;
  origen_campo: string;
}

export interface PasoSalida {
  paso: string;
  estado: EstadoPaso;
  inicio: string;
  fin: string;
  reintentos: number;
  fuente: string | null;
  procedencia: string | null;
  error: string | null;
}

export interface RelacionadaSalida {
  id: string;
  regla_id: string | null;
  regla_descripcion: string | null;
  regla_nivel: number | null;
  marca_tiempo: string | null;
  agente_nombre: string | null;
}

export interface PrioridadSalida {
  nivel: string;
  motivos: string[];
  nivel_alerta: string | null;
  importancia: string | null;
  corroborada: boolean;
}

export interface DecisionSalida {
  decision: string;
  justificacion: string;
  prioridad_considerada: string;
  analista: string | null;
  registrada_en: string;
}

export interface ExpedienteSalida {
  id: string;
  numero_caso: string | null;
  t0: string;
  t1: string | null;
  minutos_hasta_decision: number | null;
  alerta: Alerta;
  evidencia: DatoEvidencia[];
  indicadores: IndicadorSalida[];
  pasos: PasoSalida[];
  alertas_relacionadas: RelacionadaSalida[];
  total_relacionadas: number;
  prioridad: PrioridadSalida | null;
  decisiones: DecisionSalida[];
}

export interface SolicitudDecision {
  decision: Decision;
  justificacion: string;
  prioridad_considerada: Prioridad;
  analista: string;
}

export interface FiltrosCasos {
  pagina?: number;
  tamano?: number;
  prioridad?: Prioridad;
  con_decision?: boolean;
}

export type FormatoExportacion = "csv" | "json";

export interface FilaExportacion {
  id: string;
  numero_caso: string | null;
  tipo_alerta: string;
  procedimiento: string | null;
  t0: string;
  t1: string | null;
  minutos_hasta_decision: number | null;
  prioridad_sugerida: string | null;
  decision: string | null;
  prioridad_considerada: string | null;
  completitud: number;
}

export interface ArchivoExportado {
  blob: Blob;
  nombre: string;
}

type Campos<T> = Record<keyof T, true>;

export const CAMPOS = {
  ResumenCaso: {
    id: true, numero_caso: true, tipo_alerta: true, regla_id: true, regla_nivel: true,
    agente_id: true, agente_nombre: true, prioridad_sugerida: true, tiene_decision: true,
    decision: true, t0: true, t1: true,
  } satisfies Campos<ResumenCaso>,
  ListaCasos: { pagina: true, tamano: true, total: true, casos: true } satisfies Campos<ListaCasos>,
  Alerta: {
    tipo_alerta: true, marca_tiempo: true, regla_id: true, regla_nivel: true,
    regla_descripcion: true, agente_id: true, agente_nombre: true, ip_origen: true,
    ip_destino: true, usuario: true, dominio: true, archivo_ruta: true, archivo_hash: true,
    evento: true, campos_ausentes: true,
  } satisfies Campos<Alerta>,
  DatoEvidencia: {
    dato: true, valor: true, procedencia: true, obtenida_en: true,
  } satisfies Campos<DatoEvidencia>,
  IndicadorSalida: { tipo: true, valor: true, origen_campo: true } satisfies Campos<IndicadorSalida>,
  PasoSalida: {
    paso: true, estado: true, inicio: true, fin: true, reintentos: true, fuente: true,
    procedencia: true, error: true,
  } satisfies Campos<PasoSalida>,
  RelacionadaSalida: {
    id: true, regla_id: true, regla_descripcion: true, regla_nivel: true, marca_tiempo: true,
    agente_nombre: true,
  } satisfies Campos<RelacionadaSalida>,
  PrioridadSalida: {
    nivel: true, motivos: true, nivel_alerta: true, importancia: true, corroborada: true,
  } satisfies Campos<PrioridadSalida>,
  DecisionSalida: {
    decision: true, justificacion: true, prioridad_considerada: true, analista: true,
    registrada_en: true,
  } satisfies Campos<DecisionSalida>,
  ExpedienteSalida: {
    id: true, numero_caso: true, t0: true, t1: true, minutos_hasta_decision: true, alerta: true,
    evidencia: true, indicadores: true, pasos: true, alertas_relacionadas: true,
    total_relacionadas: true, prioridad: true, decisiones: true,
  } satisfies Campos<ExpedienteSalida>,
  SolicitudDecision: {
    decision: true, justificacion: true, prioridad_considerada: true, analista: true,
  } satisfies Campos<SolicitudDecision>,
  Salud: { estado: true, dependencias: true } satisfies Campos<Salud>,
  FilaExportacion: {
    id: true, numero_caso: true, tipo_alerta: true, procedimiento: true, t0: true, t1: true,
    minutos_hasta_decision: true, prioridad_sugerida: true, decision: true,
    prioridad_considerada: true, completitud: true,
  } satisfies Campos<FilaExportacion>,
} as const;
