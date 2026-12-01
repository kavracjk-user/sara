/** Qué se dibuja en la vista «En vivo». Solo con lo que entrega la API. */
import type { ResumenCaso } from "../../api/tipos";
import { leido, type Detalle } from "../../datos/detalles";
import { estadoDe, PASO_CATALOGO } from "../expediente/modelo";

export const ORDEN_PRIORIDAD = ["Alta", "Media", "Baja", "Información insuficiente"] as const;

export const CLASE_PRIORIDAD: Record<string, string> = {
  Alta: "alta", Media: "media", Baja: "baja", "Información insuficiente": "insuf",
};

export interface Equipo {
  nombre: string;
  agente: string | null;
  casos: number;
  /** La prioridad sugerida más alta entre sus casos; null si ninguno la tiene. */
  maxima: string | null;
}

export interface Externa {
  ip: string;
  equipos: string[];
  /** Casos cargados con esta IP de origen. */
  alertas: number;
  /** Alguno de esos casos tiene prioridad sugerida Alta. */
  alta: boolean;
}

const nombreDe = (c: ResumenCaso) => c.agente_nombre ?? "Sin nombre";

export function equiposDe(casos: readonly ResumenCaso[]): Equipo[] {
  const salida = new Map<string, Equipo>();
  const rango = (p: string | null) => {
    const i = (ORDEN_PRIORIDAD as readonly string[]).indexOf(p ?? "");
    return i < 0 ? ORDEN_PRIORIDAD.length : i;
  };
  for (const c of casos) {
    const nombre = nombreDe(c);
    const e = salida.get(nombre)
      ?? { nombre, agente: c.agente_id, casos: 0, maxima: null as string | null };
    e.casos += 1;
    if (rango(c.prioridad_sugerida) < rango(e.maxima)) e.maxima = c.prioridad_sugerida;
    salida.set(nombre, e);
  }
  // Orden fijo por nombre: los círculos no cambian de sitio al llegar casos.
  return [...salida.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
}

/** Externa = fuera de los rangos privados (RFC 1918) y del bucle local. */
export function esExterna(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/.exec(ip);
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  return !(a === 10 || a === 127 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31));
}

/** IP externas, de más a menos alertas. Si la API no entrega la IP de un caso, no se
 * dibuja nada. */
export function externasDe(casos: readonly ResumenCaso[],
                           detalles: ReadonlyMap<string, Detalle>): Externa[] {
  const salida = new Map<string, { equipos: Set<string>; alertas: number; alta: boolean }>();
  for (const c of casos) {
    const ip = leido(detalles.get(c.id))?.alerta.ip_origen;
    if (!ip || !esExterna(ip)) continue;
    const x = salida.get(ip) ?? { equipos: new Set<string>(), alertas: 0, alta: false };
    x.equipos.add(nombreDe(c));
    x.alertas += 1;
    x.alta ||= c.prioridad_sugerida === "Alta";
    salida.set(ip, x);
  }
  return [...salida]
    .map(([ip, x]) => ({ ip, equipos: [...x.equipos].sort(), alertas: x.alertas, alta: x.alta }))
    .sort((a, b) => b.alertas - a.alertas || a.ip.localeCompare(b.ip));
}

/** Importancia de cada equipo según el catálogo, leída de sus expedientes cargados. Si la
 * consulta del catálogo falló en un expediente, ese no dice nada (falla ≠ «No catalogado»). */
export function importanciasDe(casos: readonly ResumenCaso[],
                               detalles: ReadonlyMap<string, Detalle>): Map<string, string> {
  const salida = new Map<string, string>();
  for (const c of [...casos].sort((a, b) => (Date.parse(a.t0) || 0) - (Date.parse(b.t0) || 0))) {
    const e = leido(detalles.get(c.id));
    const importancia = e?.prioridad?.importancia;
    if (!e || !importancia || estadoDe(e.pasos, PASO_CATALOGO) === "fallido") continue;
    salida.set(nombreDe(c), importancia); // manda el expediente más reciente
  }
  return salida;
}
