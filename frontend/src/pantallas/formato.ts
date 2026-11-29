/** Textos de presentación comunes. */
export const ETIQUETA_DECISION: Record<string, string> = {
  escalar: "Escalar",
  descartar: "Descartar",
  solicitar_mas_informacion: "Solicitar más información",
};

export const ETIQUETA_TIPO: Record<string, string> = {
  autenticacion: "Autenticación",
  cambio_archivos: "Cambio de archivos",
  actividad_red: "Actividad de red",
  desconocido: "Tipo no determinado",
};

/** «2026-11-20 09:12 UTC»: fecha legible y sin ambigüedad de zona horaria. */
export function fechaUtc(iso: string | null): string {
  if (!iso) return "Dato no disponible";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Dato no disponible";
  return d.toISOString().slice(0, 16).replace("T", " ") + " UTC";
}

/** Como fechaUtc, con segundos (cadena de custodia). */
export function fechaUtcSegundos(iso: string | null): string {
  if (!iso) return "Dato no disponible";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Dato no disponible";
  return d.toISOString().slice(0, 19).replace("T", " ") + " UTC";
}

/** El motivo que explica la «Información insuficiente» (sin la línea final genérica). */
export function motivoInsuficiencia(motivos: string[]): string | null {
  const propios = motivos.filter((m) => !m.startsWith("Resultado:"));
  const clave = propios.find((m) => /catálogo|catalogada|Falta|no se pudo|no figura/i.test(m));
  return clave ?? propios[propios.length - 1] ?? null;
}
