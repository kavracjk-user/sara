/** Qué se dibuja en la vista «En vivo». Solo con lo que entrega la API. */
import type { ResumenCaso } from "../../api/tipos";
import { leido, type Detalle } from "../../datos/detalles";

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

/** IP externas por equipo. Si la API no entrega la IP de un caso, no se dibuja nada. */
export function externasDe(casos: readonly ResumenCaso[],
                           detalles: ReadonlyMap<string, Detalle>): Externa[] {
  const salida = new Map<string, Set<string>>();
  for (const c of casos) {
    const ip = leido(detalles.get(c.id))?.alerta.ip_origen;
    if (!ip || !esExterna(ip)) continue;
    salida.set(ip, (salida.get(ip) ?? new Set()).add(nombreDe(c)));
  }
  return [...salida].map(([ip, equipos]) => ({ ip, equipos: [...equipos] }))
    .sort((a, b) => a.ip.localeCompare(b.ip)).slice(0, 6);
}

export const radioDe = (casos: number) => Math.min(34, 13 + Math.sqrt(casos) * 4.5);
