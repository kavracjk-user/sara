/** Cómo se resume el expediente en papel. Solo agrupa y ordena lo que entrega la API. */
import type { DatoEvidencia, RelacionadaSalida } from "../../api/tipos";
import { fechaUtcSegundos } from "../formato";
import { NOMBRE_PASO } from "./modelo";

export const MAX_GRUPOS = 5;

/** Los códigos que se cambian por su nombre. Cualquier otro se imprime tal como llegó. */
export const CODIGOS_CON_NOMBRE: readonly string[] = [
  "P1_lectura_alerta", "P2_normalizacion", "P2_validacion", "P3_indicadores",
  "P4_catalogo_activos", "P4_alertas_relacionadas",
];

/** El motivo de la API, con el nombre en español en lugar de cada código conocido. Se
 * compara el código completo: uno más largo o distinto no se toca. */
export function motivoEnPapel(motivo: string): string {
  return motivo.replace(/\bP\d+_\w+/g, (codigo) =>
    (CODIGOS_CON_NOMBRE.includes(codigo) ? NOMBRE_PASO[codigo] ?? codigo : codigo));
}

export interface GrupoRelacionadas {
  regla_id: string | null;
  regla_nivel: number | null;
  agente_nombre: string | null;
  regla_descripcion: string | null;
  total: number;
  /** Primera y última hora legibles del grupo; null si ninguna trae hora. */
  desde: string | null;
  hasta: string | null;
  sinHora: number;
}

/**
 * Agrupa por regla, nivel y activo. La descripción también separa grupos: una misma regla
 * puede traer firmas distintas (86601). La API no entrega la IP de las relacionadas, así
 * que no se agrupa por ella ni se le atribuye la de la alerta principal.
 * Orden: mayor nivel, luego más alertas, luego la que empezó antes.
 */
export function agruparRelacionadas(alertas: readonly RelacionadaSalida[]): GrupoRelacionadas[] {
  const grupos = new Map<string, GrupoRelacionadas & { min: number; max: number }>();
  for (const a of alertas) {
    const clave = JSON.stringify([a.regla_id, a.regla_nivel, a.agente_nombre, a.regla_descripcion]);
    const g = grupos.get(clave) ?? {
      regla_id: a.regla_id ?? null, regla_nivel: a.regla_nivel ?? null,
      agente_nombre: a.agente_nombre ?? null, regla_descripcion: a.regla_descripcion ?? null,
      total: 0, desde: null, hasta: null, sinHora: 0, min: Infinity, max: -Infinity,
    };
    g.total += 1;
    const t = a.marca_tiempo ? Date.parse(a.marca_tiempo) : NaN;
    if (Number.isNaN(t)) g.sinHora += 1;
    else {
      if (t < g.min) [g.min, g.desde] = [t, a.marca_tiempo];
      if (t > g.max) [g.max, g.hasta] = [t, a.marca_tiempo];
    }
    grupos.set(clave, g);
  }
  return [...grupos.values()]
    .sort((a, b) => (b.regla_nivel ?? -1) - (a.regla_nivel ?? -1) || b.total - a.total || a.min - b.min)
    .map((g): GrupoRelacionadas => ({
      regla_id: g.regla_id, regla_nivel: g.regla_nivel, agente_nombre: g.agente_nombre,
      regla_descripcion: g.regla_descripcion, total: g.total, desde: g.desde, hasta: g.hasta,
      sinHora: g.sinHora,
    }));
}

/** «2026-11-20 · 18:05:31–18:07:02 UTC»; con las dos fechas si el rango cambia de día. */
export function rangoHoras(desde: string | null, hasta: string | null): string {
  if (!desde || !hasta) return "sin hora";
  const a = new Date(desde).toISOString();
  const b = new Date(hasta).toISOString();
  const dia = (s: string) => s.slice(0, 10);
  const hora = (s: string) => s.slice(11, 19);
  return dia(a) === dia(b)
    ? `${dia(a)} · ${hora(a)}–${hora(b)} UTC`
    : `${dia(a)} ${hora(a)} – ${dia(b)} ${hora(b)} UTC`;
}

/**
 * La hora de obtención, si TODAS las evidencias la traen y se lee igual (al segundo, que
 * es lo que se imprime). Si alguna difiere o falta, null: va fila por fila.
 */
export function horaUnica(evidencia: readonly DatoEvidencia[]): string | null {
  const horas = new Set(evidencia.map((e) => {
    const valida = typeof e.obtenida_en === "string" && !Number.isNaN(Date.parse(e.obtenida_en));
    return valida ? fechaUtcSegundos(e.obtenida_en) : null;
  }));
  return horas.size === 1 ? [...horas][0] ?? null : null;
}

/** Hora de Bolivia (UTC-4 todo el año, sin horario de verano). */
export function fechaBolivia(iso: string): string {
  const t = Date.parse(iso) - 4 * 3_600_000;
  return `${new Date(t).toISOString().slice(0, 19).replace("T", " ")} (hora de Bolivia, UTC-4)`;
}

/** Texto como cadena CSS (para `content`): sin comillas, barras ni saltos que la rompan. */
export function cadenaCss(texto: string): string {
  const limpio = texto.replace(/[\p{Cc}<>]/gu, " ").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${limpio}"`;
}

/** Pie y numeración en los márgenes de la hoja (Chrome y Edge 131 o posteriores). */
export function reglasDePagina(pie: string): string {
  const letra = 'font-family: "IBM Plex Mono", monospace; font-size: 7.5pt; color: #5e574b;';
  return `@page { size: A4; margin: 14mm 16mm; `
    + `@bottom-left { content: ${cadenaCss(pie)}; ${letra} } `
    + `@bottom-right { content: "Página " counter(page) " de " counter(pages); ${letra} } }`;
}
