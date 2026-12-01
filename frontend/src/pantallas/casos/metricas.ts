/** Cifras de la vista Casos, calculadas SOLO con lo cargado de la API. */
import type { ResumenCaso } from "../../api/tipos";
import { leido, type Detalle } from "../../datos/detalles";
import { estadoDe, PASO_CATALOGO } from "../expediente/modelo";
import { contar } from "../orden";

/** Media de t1 − t0 (minutos) de los casos con decisión. t0 = SARA investigó. */
export function tiempoMedioADecision(casos: readonly ResumenCaso[]) {
  const minutos = casos
    .map((c) => (c.t1 ? (Date.parse(c.t1) - Date.parse(c.t0)) / 60_000 : NaN))
    .filter((m) => Number.isFinite(m) && m >= 0);
  if (minutos.length === 0) return null;
  return { minutos: minutos.reduce((a, b) => a + b, 0) / minutos.length, casos: minutos.length };
}

export function duracion(minutos: number): string {
  if (minutos < 1) return "< 1 min";
  if (minutos < 60) return `${Math.round(minutos)} min`;
  if (minutos < 48 * 60) return `${(minutos / 60).toFixed(1)} h`;
  return `${(minutos / 1440).toFixed(1)} d`;
}

/** Casos cuyo activo no está en el catálogo. Si la consulta falló, no se sabe: no cuenta.
 * `pendientes` = expedientes que faltan (o que no se pudieron leer). */
export function sinCatalogar(casos: readonly ResumenCaso[], detalles: ReadonlyMap<string, Detalle>) {
  let total = 0;
  let pendientes = 0;
  for (const c of casos) {
    const e = leido(detalles.get(c.id));
    if (!e) pendientes += 1;
    else if (e.prioridad?.importancia === "No catalogado"
             && estadoDe(e.pasos, PASO_CATALOGO) !== "fallido") total += 1;
  }
  return { total, pendientes };
}

export const resumenKpis = contar;

export interface Hora {
  /** Inicio de la hora, en UTC: «2026-11-20T09». */
  clave: string;
  total: number;
  alta: number;
}

/** Casos por hora de investigación (t0): las últimas horas con casos, en orden. */
export function porHora(casos: readonly ResumenCaso[], maximo = 24): Hora[] {
  const horas = new Map<string, Hora>();
  for (const c of casos) {
    const d = new Date(c.t0);
    if (Number.isNaN(d.getTime())) continue;
    const clave = d.toISOString().slice(0, 13);
    const h = horas.get(clave) ?? { clave, total: 0, alta: 0 };
    h.total += 1;
    if (c.prioridad_sugerida === "Alta") h.alta += 1;
    horas.set(clave, h);
  }
  return [...horas.values()].sort((a, b) => a.clave.localeCompare(b.clave)).slice(-maximo);
}

export function porEquipo(casos: readonly ResumenCaso[]) {
  const n = new Map<string, number>();
  for (const c of casos) {
    const nombre = c.agente_nombre ?? "Sin nombre";
    n.set(nombre, (n.get(nombre) ?? 0) + 1);
  }
  return [...n].map(([equipo, total]) => ({ equipo, total }))
    .sort((a, b) => b.total - a.total || a.equipo.localeCompare(b.equipo));
}

export const PERIODOS = [
  { valor: "todo", texto: "Todo", ms: Infinity },
  { valor: "1h", texto: "Última hora", ms: 3_600_000 },
  { valor: "24h", texto: "Últimas 24 horas", ms: 86_400_000 },
  { valor: "7d", texto: "Últimos 7 días", ms: 7 * 86_400_000 },
] as const;
export type Periodo = (typeof PERIODOS)[number]["valor"];

export function enPeriodo(c: ResumenCaso, periodo: Periodo, ahora: number): boolean {
  const ms = PERIODOS.find((p) => p.valor === periodo)?.ms ?? Infinity;
  return ms === Infinity || ahora - Date.parse(c.t0) <= ms;
}

export function hace(iso: string, ahora: number): string {
  const s = Math.floor((ahora - Date.parse(iso)) / 1000);
  if (!Number.isFinite(s)) return "—";
  if (s < 60) return "hace < 1 min";
  if (s < 3600) return `hace ${Math.floor(s / 60)} min`;
  if (s < 86400) return `hace ${Math.floor(s / 3600)} h`;
  return `hace ${Math.floor(s / 86400)} d`;
}
