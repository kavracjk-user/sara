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
  actividad_web: "Actividad web", // solo en la demostración
  desconocido: "Tipo no determinado",
};

/** Dato ausente: la API envió el campo sin valor. */
export const NO_DISPONIBLE = "Dato no disponible";
/** La clave ni siquiera vino: no se sabe si el dato existe. */
export const NO_ENVIADO = "La API no envió este campo";

function fecha(iso: string | null | undefined, largo: number): string {
  if (iso === undefined) return NO_ENVIADO;
  if (iso === null || iso === "" || iso === "dato no disponible") return NO_DISPONIBLE;
  const d = new Date(iso);
  // Llegó algo que no se sabe interpretar: se muestra tal cual, no como ausente.
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toISOString().slice(0, largo).replace("T", " ") + " UTC";
}

/** «2026-11-20 09:12 UTC»: fecha legible y sin ambigüedad de zona horaria. */
export function fechaUtc(iso: string | null | undefined): string {
  return fecha(iso, 16);
}

/** Como fechaUtc, con segundos (cadena de custodia). */
export function fechaUtcSegundos(iso: string | null | undefined): string {
  return fecha(iso, 19);
}

/** El motivo que explica la «Información insuficiente» (sin la línea final genérica). */
export function motivoInsuficiencia(motivos: string[]): string | null {
  const propios = motivos.filter((m) => !m.startsWith("Resultado:"));
  const clave = propios.find((m) => /catálogo|catalogada|Falta|no se pudo|no figura/i.test(m));
  return clave ?? propios[propios.length - 1] ?? null;
}
