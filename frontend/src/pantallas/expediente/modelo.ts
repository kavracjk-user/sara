/**
 * Cómo se lee un expediente de la API para mostrarlo. No calcula prioridades: la
 * prioridad, el nivel, la importancia y los motivos vienen siempre de la API.
 */
import type { Alerta, EstadoPaso, ExpedienteSalida, PasoSalida } from "../../api/tipos";
import { NO_DISPONIBLE, NO_ENVIADO } from "../formato";

export const PASO_CATALOGO = "P4_catalogo_activos";
export const PASO_RELACIONADAS = "P4_alertas_relacionadas";

export const NOMBRE_PASO: Record<string, string> = {
  P1_lectura_alerta: "Leer la alerta del índice",
  P2_normalizacion: "Normalizar la alerta",
  P2_validacion: "Validar los campos obligatorios",
  P3_indicadores: "Extraer indicadores",
  P4_catalogo_activos: "Consultar el catálogo de activos",
  P4_alertas_relacionadas: "Buscar alertas relacionadas",
};

export const ESTADO_PASO: Record<EstadoPaso, { texto: string; marca: string; explicacion: string }> = {
  con_resultado: {
    texto: "Con resultado", marca: "✓",
    explicacion: "El paso se completó y devolvió datos.",
  },
  sin_resultado: {
    texto: "Sin resultado", marca: "0",
    explicacion: "La consulta se hizo bien y no encontró nada. Eso no significa que sea inofensivo.",
  },
  fallido: {
    texto: "Fallido", marca: "✕",
    explicacion: "El paso falló: falta este contexto. No significa que el riesgo sea bajo.",
  },
  no_aplicable: {
    texto: "No aplicable", marca: "—",
    explicacion: "La alerta no tiene el dato que este paso necesita.",
  },
};

export const ETIQUETA_DATO: Record<string, string> = {
  id_wazuh: "Id de Wazuh",
  marca_tiempo: "Marca de tiempo",
  regla_id: "Regla",
  regla_nivel: "Nivel de la regla",
  regla_descripcion: "Descripción de la regla",
  agente_id: "Id del agente",
  agente_nombre: "Agente",
  full_log: "Registro original",
  ip_origen: "IP de origen",
  ip_destino: "IP de destino",
  usuario: "Usuario",
  dominio: "Dominio",
  archivo_ruta: "Archivo",
  archivo_hash: "Hash del archivo",
  evento: "Evento",
  firma: "Firma",
};

export { NO_DISPONIBLE, NO_ENVIADO };

export function esNoDisponible(valor: unknown): boolean {
  return valor === null || valor === undefined || valor === "" || valor === "dato no disponible";
}

export function textoValor(valor: unknown): string {
  if (valor === undefined) return NO_ENVIADO;
  if (esNoDisponible(valor)) return NO_DISPONIBLE;
  return typeof valor === "object" ? JSON.stringify(valor) : String(valor);
}

/** Campos propios de cada tipo de alerta; los que no aplican al tipo no se listan. */
const CAMPOS_DEL_TIPO: Record<string, (keyof Alerta)[]> = {
  autenticacion: ["ip_origen", "usuario"],
  cambio_archivos: ["archivo_ruta", "evento", "archivo_hash"],
  actividad_red: ["ip_origen", "ip_destino", "dominio"],
};
const OPCIONALES: (keyof Alerta)[] = [
  "ip_origen", "ip_destino", "usuario", "dominio", "archivo_ruta", "evento", "archivo_hash",
];

export function camposDeLaAlerta(alerta: Alerta): { campo: string; valor: unknown }[] {
  const propios = CAMPOS_DEL_TIPO[alerta.tipo_alerta] ?? [];
  const extra = OPCIONALES.filter((c) => !propios.includes(c) && alerta[c] !== null);
  const ausentes = alerta.campos_ausentes.filter(
    (c) => OPCIONALES.includes(c as keyof Alerta) && !propios.includes(c as keyof Alerta),
  ) as (keyof Alerta)[];
  return [...new Set([...propios, ...ausentes, ...extra])].map((c) => ({ campo: c, valor: alerta[c] }));
}

export function estadoDe(pasos: PasoSalida[], nombre: string): EstadoPaso | undefined {
  return pasos.find((p) => p.paso === nombre)?.estado;
}

/** Qué faltó para sugerir una prioridad («Información insuficiente»). */
export function datosFaltantes(e: ExpedienteSalida): string[] {
  const faltan: string[] = [];
  const a = e.alerta;
  if (a.tipo_alerta === "desconocido") {
    faltan.push(`Tipo de alerta: la regla ${a.regla_id ?? "(sin id)"} no está catalogada.`);
  }
  if (a.regla_nivel === null) {
    faltan.push("Nivel de la regla de Wazuh: la alerta no lo trae.");
  }
  if (e.prioridad?.importancia === "No catalogado" || e.prioridad?.importancia === null) {
    faltan.push(
      estadoDe(e.pasos, PASO_CATALOGO) === "fallido"
        ? "Importancia del activo: la consulta al catálogo falló; no se sabe si el activo está catalogado."
        : `Importancia del activo: el agente ${a.agente_id ?? "(sin id)"} no figura en el catálogo local.`,
    );
  }
  return faltan;
}

/** «Sube de Media a Alta», si la API indica que las relacionadas subieron un nivel. */
export function subidaPorRelacionadas(motivos: string[]): { de: string; a: string } | null {
  for (const m of motivos) {
    const r = /sube de (.+?) a (.+?)\.?$/.exec(m);
    if (r?.[1] && r[2]) return { de: r[1], a: r[2] };
  }
  return null;
}

/**
 * Tabla 3.5 (backend/sara/dominio/priority.py, MATRIZ). Solo se DIBUJA para explicar la
 * sugerencia; una prueba la compara con el archivo del backend.
 */
export const COLUMNAS_MATRIZ = ["Alta", "Media", "Baja", "No catalogado"] as const;
export const FILAS_MATRIZ = ["Alto", "Medio", "Bajo"] as const;
export const MATRIZ: Record<(typeof FILAS_MATRIZ)[number], string[]> = {
  Alto: ["Alta", "Alta", "Media", "Insuf."],
  Medio: ["Media", "Media", "Baja", "Insuf."],
  Bajo: ["Media", "Baja", "Baja", "Insuf."],
};
